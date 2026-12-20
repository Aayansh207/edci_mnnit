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

import {
  planReview,
  retryTargets,
  eligibilityExplanation,
  resumeExpired,
} from "../src/features/admin/review-plan.js";

test("review plan warns about unavailable actions and retries only confirmed failures", () => {
  const rows = ["one", "two", "three"].map((id, index) => ({
    id,
    status: "SUBMITTED",
    eligibilityStatus: index === 1 ? "NEEDS_REVIEW" : "ELIGIBLE",
    allowedActions: index === 2 ? [] : [{ action: "VERIFY", label: "Verify" }],
  }));
  const plan = planReview(rows, "VERIFY");
  assert.equal(plan[1].warning, "Eligibility requires review");
  assert.equal(plan[2].skip, true);
  const results = [
    { applicationId: "one", success: true },
    { applicationId: "two", success: false },
    { applicationId: "three", success: false, skipped: true },
  ];
  assert.deepEqual(retryTargets(results), ["two"]);
});
test("flagging separates review status from eligibility and keeps internal remarks", () => {
  const app = { id: "a", name: "Test", status: "Submitted", eligibility: "Eligible", history: [] };
  const { updated } = reviewBatch([app], ["a"], "Flag for review", "2026-12-20", "Verify score");
  assert.equal(updated[0].status, "Under review");
  assert.equal(updated[0].eligibility, "Pending");
  assert.equal(updated[0].history[0].remarks, "Verify score");
  assert.doesNotMatch(eligibilityExplanation("NEEDS_REVIEW"), /satisfied/);
  assert.match(eligibilityExplanation("ELIGIBLE"), /satisfied/);
  assert.equal(resumeExpired("2026-12-20T12:00:00Z", Date.parse("2026-12-20T12:00:00Z")), true);
});
