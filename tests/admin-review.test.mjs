import assert from "node:assert/strict";
import test from "node:test";
import { reviewBatch } from "../src/features/admin/sample-review.js";

test("a mixed bulk review updates only eligible selections and records each result", () => {
  const sample = { name: "Applicant", status: "Submitted", eligibility: "Eligible", history: [] };
  const rows = [
    { ...sample, id: "ready" },
    { ...sample, id: "pending", eligibility: "Pending" },
    { ...sample, id: "closed", status: "Rejected" },
    { ...sample, id: "other" },
  ];
  const ids = ["ready", "pending", "closed"];
  const date = "2026-12-18";
  const { results, updated } = reviewBatch(rows, ids, "Verify", date);
  assert.deepEqual(
    results.map((result) => [result.id, result.status, Boolean(result.failure)]),
    [
      ["ready", "Verified", false],
      ["pending", "Submitted", true],
      ["closed", "Rejected", true],
    ],
  );
  assert.deepEqual(updated[0].history, [{ status: "Verified", date }]);
  assert.deepEqual(updated.slice(1), rows.slice(1));
  assert.deepEqual(rows[0].history, []);
  const retry = reviewBatch(updated, ids, "Verify", date);
  assert.deepEqual(retry.updated, updated);
  assert.ok(retry.results.every((result) => result.failure));
});
