import { z } from "zod";
import { localPage, sortCapabilities } from "../../lib/pagination.js";
import { auditColumns } from "./table-columns.js";
import { ACCOUNT_STATUS, APPLICATION_STATUS, ELIGIBILITY_STATUS } from "../../constants/roles.js";

const filterSchema = z
  .object({
    actorId: z.uuid({ error: "Enter a valid actor UUID." }).optional(),
    entityId: z.uuid({ error: "Enter a valid entity UUID." }).optional(),
    action: z.string().max(100).optional(),
    entityType: z.string().max(100).optional(),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    path: ["to"],
    message: "End date must be on or after the start date.",
  });

export function auditFilters(values) {
  const trimmed = Object.entries(values).map(([key, value]) => [key, value.trim()]);
  return filterSchema.safeParse(Object.fromEntries(trimmed.filter(([, value]) => value)));
}

// Date-only strings are interpreted as UTC by the API. Send explicit IST
// boundaries so selecting the same day includes its entire local day.
export function auditQuery({ page = 1, pageSize = 10, filters }) {
  const { from, to, ...rest } = filters;
  return {
    page,
    pageSize,
    filters: {
      ...rest,
      ...(from && { from: from + "T00:00:00.000+05:30" }),
      ...(to && { to: to + "T23:59:59.999+05:30" }),
    },
  };
}

const status = z.enum([
  ...Object.values(APPLICATION_STATUS),
  "DRAFT",
  "PUBLISHED",
  "PAUSED",
  "CLOSED",
  "ARCHIVED",
  "ACTIVE",
  "INACTIVE",
  "SCHEDULED",
  "RESCHEDULED",
  "COMPLETED",
  "CANCELLED",
  "PENDING",
  "READY",
]);
const visibleFields = {
  status: ["Status", status],
  eligibilityStatus: ["Eligibility", z.enum(ELIGIBILITY_STATUS)],
  verificationStatus: ["Verification", z.enum(["PENDING", "VERIFIED", "REJECTED"])],
  accountStatus: ["Account", z.enum(ACCOUNT_STATUS)],
  profileCompleted: ["Profile complete", z.boolean()],
  batchYear: ["Batch year", z.number().int().min(2020).max(2035)],
  currentSemester: ["Semester", z.number().int().min(1).max(10)],
  branchId: ["Branch ID", z.uuid()],
  fullName: ["Full name", null],
  phone: ["Phone", null],
  enrollmentNumber: ["Enrollment number", null],
};

function safeValue(value, schema) {
  if (value == null) return "—";
  return schema?.safeParse(value).success ? String(value) : "Hidden";
}

// Inspect a fixed set of scalar fields. Never walk or serialize arbitrary
// snapshots, upload details, feedback, contact information or raw metadata.
function safeEntry(entry) {
  const { id, action, createdAt, entityId, entityType, actor, actorId, oldValues, newValues } = entry;
  const changes = [];
  for (const [key, [label, schema]] of Object.entries(visibleFields)) {
    const before = oldValues?.[key];
    const after = newValues?.[key];
    if (before === after) continue;
    changes.push({ label, before: safeValue(before, schema), after: safeValue(after, schema) });
  }
  const correction = action === "ADMIN_UPDATE_STUDENT_PROFILE" && entityType === "STUDENT_PROFILE";
  const reason = correction && entry.metadata?.reason;
  return {
    id,
    action,
    createdAt,
    entityId,
    entityType,
    actorId: actorId ?? actor?.id,
    actor: actor?.email || actor?.role || (actorId ? "Unavailable actor" : "System"),
    changes,
    reason: typeof reason === "string" ? reason.slice(0, 500) : null,
  };
}

export function safeAuditPage(result) {
  const { items, page, pageSize, total } = result;
  return { page, pageSize, total, items: items.map(safeEntry), ...sortCapabilities(result, auditColumns) };
}

export function sampleAuditPage(logs, query) {
  const { from, to, ...match } = query.filters;
  const filtered = logs.filter(
    (entry) =>
      (!from || Date.parse(entry.createdAt) >= Date.parse(from)) &&
      (!to || Date.parse(entry.createdAt) <= Date.parse(to)) &&
      Object.entries(match).every(([key, value]) => entry[key]?.toLowerCase() === value.toLowerCase()),
  );
  return localPage(filtered.map(safeEntry), query, auditColumns);
}
