import assert from "node:assert/strict";
import test from "node:test";
import { istDay } from "../src/features/admin/dates.js";
import {
  openingDiff,
  criteriaChanges,
  sampleOpeningsPage,
  sampleOpening,
} from "../src/features/admin/opening-data.js";
import { createSampleService } from "../src/features/admin/sample-service.js";

test("opening edits compare IST dates and unordered criteria, preserve zero and preview explicit clears", () => {
  const initial = {
    deadline: "2026-12-20T18:29:59.999Z",
    eligibleBranches: [{ id: "b", code: "ME" }],
    eligibleBatchYears: [2027, 2028],
    maxBacklogs: 2,
  };
  assert.equal(istDay("2026-12-20T18:30:00Z"), "2026-12-21");
  const diff = openingDiff(initial, {
    deadline: "2026-12-20",
    eligibleBranchIds: [],
    eligibleBatchYears: [2028, 2027],
    maxBacklogs: 0,
  });
  assert.deepEqual(diff, { eligibleBranchIds: [], maxBacklogs: 0 });
  assert.deepEqual(
    criteriaChanges(initial, diff, []).map((c) => c.after),
    ["All branches", "0"],
  );
});

test("preview openings combine filters, reject inactive publication and retain application records", () => {
  const service = createSampleService("test", { getItem: () => null, setItem: () => {} });
  const data = service.load();
  const filters = {
    search: "orbit",
    companyId: "company-0",
    employmentType: "INTERN",
    workMode: "ONSITE",
    status: "PUBLISHED",
  };
  const rows = sampleOpeningsPage(data, { filters });
  assert.equal(rows.total, 1);
  const id = rows.items[0].id;
  const save = (status) =>
    service.mutate({ type: "upsert", section: "openings", id, fields: { status } }).data;
  const paused = save("Paused");
  assert.equal(sampleOpening(paused, id).allowedActions[0].action, "publish");
  assert.deepEqual(paused.applications, data.applications);
  service.mutate({ type: "upsert", section: "companies", id: "company-0", fields: { active: false } });
  assert.throws(() => save("Published"), { status: 422 });
});
