import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluateEligibility } from "../eligibility.evaluator.js";

const baseStudent = {
  branchId: "branch-cse",
  batchYear: 2027,
  currentSemester: 6,
};

const baseAcademics = [
  {
    qualification: "UG",
    passingYear: 2027,
    percentageOrCgpa: 8.5,
    backlogs: 0,
    verificationStatus: "VERIFIED",
  },
];

const baseOpening = {
  minCgpa: 7.5,
  maxBacklogs: 0,
  eligibleBatchYears: [2027],
  minSemester: 5,
  maxSemester: 8,
  eligibleBranches: [{ branchId: "branch-cse" }, { branchId: "branch-it" }],
};

describe("evaluateEligibility", () => {
  it("returns ELIGIBLE when all criteria are satisfied", () => {
    const result = evaluateEligibility({
      studentProfile: baseStudent,
      academics: baseAcademics,
      opening: baseOpening,
    });

    assert.equal(result.status, "ELIGIBLE");
    assert.deepEqual(result.reasons, []);
    assert.equal(result.snapshot.criteria.minCgpa, 7.5);
    assert.equal(result.snapshot.student.percentageOrCgpa, 8.5);
  });

  it("returns INELIGIBLE when CGPA is below minCgpa", () => {
    const result = evaluateEligibility({
      studentProfile: baseStudent,
      academics: [{ ...baseAcademics[0], percentageOrCgpa: 6.9 }],
      opening: baseOpening,
    });

    assert.equal(result.status, "INELIGIBLE");
    assert.ok(result.reasons.includes("Minimum CPI/CGPA requirement not satisfied"));
  });

  it("returns INELIGIBLE when backlogs exceed maxBacklogs", () => {
    const result = evaluateEligibility({
      studentProfile: baseStudent,
      academics: [{ ...baseAcademics[0], backlogs: 2 }],
      opening: baseOpening,
    });

    assert.equal(result.status, "INELIGIBLE");
    assert.ok(result.reasons.includes("Backlog limit exceeded"));
  });

  it("returns INELIGIBLE when branch is not in eligibleBranches", () => {
    const result = evaluateEligibility({
      studentProfile: { ...baseStudent, branchId: "branch-me" },
      academics: baseAcademics,
      opening: baseOpening,
    });

    assert.equal(result.status, "INELIGIBLE");
    assert.ok(result.reasons.includes("Branch not included in eligible branches"));
  });

  it("returns INELIGIBLE when batchYear is not eligible", () => {
    const result = evaluateEligibility({
      studentProfile: { ...baseStudent, batchYear: 2026 },
      academics: baseAcademics,
      opening: baseOpening,
    });

    assert.equal(result.status, "INELIGIBLE");
    assert.ok(result.reasons.includes("Graduation batch not eligible"));
  });

  it("returns INELIGIBLE when semester is outside configured range", () => {
    const result = evaluateEligibility({
      studentProfile: { ...baseStudent, currentSemester: 4 },
      academics: baseAcademics,
      opening: baseOpening,
    });

    assert.equal(result.status, "INELIGIBLE");
    assert.ok(result.reasons.some((r) => r.includes("Minimum semester requirement")));
  });

  it("returns NEEDS_REVIEW when academic records are missing", () => {
    const result = evaluateEligibility({
      studentProfile: baseStudent,
      academics: [],
      opening: baseOpening,
    });

    assert.equal(result.status, "NEEDS_REVIEW");
    assert.ok(result.reasons.includes("Academic information missing"));
  });
});
