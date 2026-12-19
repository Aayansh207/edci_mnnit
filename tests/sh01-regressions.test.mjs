import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateEligibility } from "../src/modules/eligibility/eligibility.evaluator.js";
import { updateCompanySchema } from "../src/modules/companies/companies.validation.js";
import { updateOpeningSchema } from "../src/modules/openings/openings.validation.js";
import { updateAcademicSchema } from "../src/modules/students/students.validation.js";

describe("SH-01 schema & evaluator regressions", () => {
  it("PV-01: partial company description edit does not inject default ACTIVE status", () => {
    const parsed = updateCompanySchema.parse({ description: "Updated description" });
    assert.equal("status" in parsed, false);
  });

  it("PV-02: partial opening title edit does not inject empty branch/batch arrays", () => {
    const parsed = updateOpeningSchema.parse({ title: "Updated Title" });
    assert.equal("eligibleBranchIds" in parsed, false);
    assert.equal("eligibleBatchYears" in parsed, false);
  });

  it("PB-01: partial academic institution edit preserves omitted backlogs while explicit zero works", () => {
    const partialEdit = updateAcademicSchema.parse({ institution: "Updated Institute" });
    assert.equal("backlogs" in partialEdit, false);

    const explicitZero = updateAcademicSchema.parse({ backlogs: 0 });
    assert.equal(explicitZero.backlogs, 0);
  });

  it("PB-02: percentage score (55) vs CGPA threshold (8.5) requires unit compatibility or review", () => {
    const result = evaluateEligibility({
      studentProfile: {
        branchId: "branch-cse",
        batchYear: 2027,
        currentSemester: 6,
      },
      academics: [
        {
          qualification: "UG",
          passingYear: 2027,
          percentageOrCgpa: 55,
          backlogs: 0,
          verificationStatus: "VERIFIED",
        },
      ],
      opening: {
        minCgpa: 8.5,
        maxBacklogs: 0,
        eligibleBatchYears: [2027],
        minSemester: 5,
        maxSemester: 8,
        eligibleBranches: [{ branchId: "branch-cse" }],
      },
    });

    assert.notEqual(result.status, "ELIGIBLE");
  });
});
