import assert from "node:assert/strict";
import test from "node:test";
import { fetchAdminAuditPage } from "../src/features/admin/admin-api-service.js";
import {
  auditFilters,
  auditQuery,
  safeAuditPage,
  sampleAuditPage,
} from "../src/features/admin/audit-view.js";
import { permissionsFor } from "../src/features/admin/permissions.js";
import { createSampleService } from "../src/features/admin/sample-service.js";
import { sampleAuditLogs } from "../src/features/admin/sample-audit.js";
import { listAuditLogsQuerySchema } from "../src/modules/audit/audit.validation.js";

test("audit navigation is restricted to managers", () => {
  for (const role of ["HR", "STUDENT", "unknown"])
    assert.ok(!permissionsFor(role).sections.includes("audit-logs"));
  for (const role of ["ADMIN", "SUPER_ADMIN"])
    assert.ok(permissionsFor(role).sections.includes("audit-logs"));
});

test("audit form rejects invalid UUIDs, impossible dates and reversed ranges before applying", () => {
  for (const input of [
    { actorId: "invalid" },
    { entityId: "invalid" },
    { from: "2026-02-31" },
    { from: "2026-12-16", to: "2026-12-15" },
    { action: "a".repeat(101) },
  ]) {
    assert.equal(auditFilters(input).success, false);
  }
  assert.deepEqual(auditFilters({ action: "  Opening_Closed ", entityId: "   " }).data, {
    action: "Opening_Closed",
  });
});

test("one full IST day survives the live request and the backend query parser", async (t) => {
  const filters = { from: "2026-12-15", to: "2026-12-15", action: "OPENING_CLOSED" };
  const query = auditQuery({ filters, page: 2 });
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: { items: [], total: 10, page: 2, pageSize: 10 } }),
  );
  await fetchAdminAuditPage(query);
  const url = new URL(String(fetch.mock.calls[0].arguments[0]), "http://localhost");
  assert.equal(url.pathname, "/api/v1/admin/audit-logs");
  const parsed = listAuditLogsQuerySchema.parse(Object.fromEntries(url.searchParams));
  assert.equal(parsed.page, 2);
  assert.equal(parsed.from.toISOString(), "2026-12-14T18:30:00.000Z");
  assert.equal(parsed.to.toISOString(), "2026-12-15T18:29:59.999Z");
  const dates = [
    "2026-12-14T18:29:59.999Z",
    parsed.from.toISOString(),
    parsed.to.toISOString(),
    "2026-12-15T18:30:00.000Z",
  ];
  const rows = dates.map((createdAt) => ({ createdAt, action: "opening_closed" }));
  assert.equal(sampleAuditPage(rows, { ...query, page: 1 }).total, 2);
  fetch.mock.mockImplementation(async () => Response.json({ success: false }, { status: 403 }));
  await assert.rejects(fetchAdminAuditPage(query), { status: 403 });
});

test("audit projections keep only permitted scalar differences, even for large records", () => {
  const secret = "DO_NOT_DISPLAY";
  const entry = {
    actor: null,
    actorId: null,
    oldValues: { status: "ACTIVE", currentSemester: 4, batchYear: 2027 },
    newValues: {
      status: secret,
      currentSemester: 5,
      batchYear: 2027,
      phone: secret,
      branchId: { secret },
      notes: Array(10000).fill(secret),
    },
    metadata: { reason: secret, key: secret },
  };
  const page = safeAuditPage({ items: [entry], page: 1, pageSize: 10, total: 1 });
  assert.equal(page.items[0].actor, "System");
  assert.equal(page.items[0].reason, null);
  assert.ok(!JSON.stringify(page).includes(secret));
  assert.deepEqual(page.items[0].changes, [
    { label: "Status", before: "ACTIVE", after: "Hidden" },
    { label: "Semester", before: "4", after: "5" },
    { label: "Branch ID", before: "—", after: "Hidden" },
    { label: "Phone", before: "—", after: "Hidden" },
  ]);
});

test("a saved preview correction can be located by actor and entity after reload", () => {
  let saved;
  const storage = {
    getItem: () => saved,
    setItem: (_, value) => {
      saved = value;
    },
  };
  const service = createSampleService("preview", storage);
  const student = service.load().students[0];
  const command = {
    type: "correctStudent",
    role: "ADMIN",
    id: student.id,
    fields: { currentSemester: 6, reason: "Verified term" },
  };
  service.mutate(command);
  const logs = createSampleService("preview", storage).load().auditLogs;
  const filters = {
    actorId: logs[0].actorId,
    entityId: student.id,
    entityType: "student_profile",
    action: "admin_update_student_profile",
  };
  const page = sampleAuditPage(logs, auditQuery({ filters }));
  assert.equal(page.total, 1);
  assert.deepEqual(page.items[0].changes, [{ label: "Semester", before: "5", after: "6" }]);
  assert.equal(page.items[0].reason, "Verified term");
  assert.equal(
    sampleAuditPage(logs, auditQuery({ filters: { ...filters, action: "ADMIN_UPDATE" } })).total,
    0,
  );
  assert.equal(sampleAuditPage(sampleAuditLogs(), auditQuery({ filters: {}, page: 2 })).items.length, 2);
});
