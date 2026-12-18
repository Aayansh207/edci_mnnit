import { z } from "zod";

const emptyToUndefined = (val) =>
  typeof val === "string" && val.trim() === "" ? undefined : val;

const optionalUuidQuery = z.preprocess(
  emptyToUndefined,
  z.string().uuid("Must be a valid UUID").optional()
);

const optionalStringQuery = (max) =>
  z.preprocess(emptyToUndefined, z.string().trim().min(1).max(max).optional());

function parseDateInput(val, { endOfDay = false } = {}) {
  if (val === undefined || val === null) return undefined;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return undefined;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return new Date(`${trimmed}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`);
    }
    return new Date(trimmed);
  }
  if (val instanceof Date) return val;
  return val;
}

const optionalStartDateQuery = z.preprocess(
  (val) => parseDateInput(val, { endOfDay: false }),
  z.date({ error: "from must be a valid date or ISO-8601 datetime" }).optional()
);

const optionalEndDateQuery = z.preprocess(
  (val) => parseDateInput(val, { endOfDay: true }),
  z.date({ error: "to must be a valid date or ISO-8601 datetime" }).optional()
);

export const listAuditLogsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    actorId: optionalUuidQuery,
    action: optionalStringQuery(100),
    entityType: optionalStringQuery(100),
    entityId: optionalUuidQuery,
    from: optionalStartDateQuery,
    to: optionalEndDateQuery,
  })
  .superRefine((data, ctx) => {
    if (data.from && data.to && data.from > data.to) {
      ctx.addIssue({
        code: "custom",
        path: ["to"],
        message: "'to' date must be on or after 'from' date",
      });
    }
  });
