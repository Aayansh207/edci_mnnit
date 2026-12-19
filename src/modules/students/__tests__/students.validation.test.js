import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createAcademicSchema,
  updateAcademicSchema,
  createStudentProfileSchema,
  updateStudentProfileSchema,
  adminListStudentsQuerySchema,
  adminUpdateStudentSchema,
} from "../students.validation.js";

describe("PB-01: academic validation schemas", () => {
  it("defaults omitted backlogs to 0 on create", () => {
    const parsed = createAcademicSchema.parse({
      qualification: "UG",
      institution: "MNNIT",
      boardOrUniversity: "MNNIT",
      passingYear: 2027,
      percentageOrCgpa: 8.2,
    });

    assert.equal(parsed.backlogs, 0);
  });

  it("does NOT emit backlogs: 0 on partial update when backlogs is omitted", () => {
    const parsed = updateAcademicSchema.parse({ institution: "New College" });

    assert.deepEqual(parsed, { institution: "New College" });
    assert.equal("backlogs" in parsed, false);
  });

  it("preserves explicit backlogs: 0 on partial update", () => {
    const parsed = updateAcademicSchema.parse({ backlogs: 0 });
    assert.equal(parsed.backlogs, 0);
  });

  it("rejects empty partial update payloads", () => {
    assert.throws(() => updateAcademicSchema.parse({}));
  });

  it("rejects negative, fractional, blank string, null, and boolean backlogs", () => {
    for (const invalid of [-1, 1.5, "", "   ", null, false, true]) {
      assert.throws(
        () => updateAcademicSchema.parse({ backlogs: invalid }),
        `Expected backlogs=${JSON.stringify(invalid)} to fail`
      );
    }
  });

  it("rejects scores > 10 when gradeScale is CGPA_10 and accepts 55 for PERCENT_100", () => {
    assert.throws(() =>
      createAcademicSchema.parse({
        qualification: "UG",
        institution: "MNNIT",
        boardOrUniversity: "MNNIT",
        passingYear: 2027,
        percentageOrCgpa: 55,
        gradeScale: "CGPA_10",
      })
    );

    const pct = createAcademicSchema.parse({
      qualification: "CLASS_12",
      institution: "School",
      boardOrUniversity: "CBSE",
      passingYear: 2023,
      percentageOrCgpa: 55,
      gradeScale: "PERCENT_100",
    });
    assert.equal(pct.gradeScale, "PERCENT_100");
    assert.equal(pct.percentageOrCgpa, 55);
  });
});

describe("PB-03: student profile & phone validation", () => {
  const validBranchId = "11111111-1111-4111-8111-111111111111";

  it("accepts valid phone numbers with formatting and 10-15 digits", () => {
    const parsed = createStudentProfileSchema.parse({
      enrollmentNumber: "20234001",
      fullName: "Prabhat Dubey",
      phone: "+91 98765-43210",
      branchId: validBranchId,
      batchYear: 2027,
      currentSemester: 6,
    });

    assert.equal(parsed.phone, "+91 98765-43210");
  });

  it("rejects phones made of spaces/hyphens or fewer than 10 digits", () => {
    for (const badPhone of ["---   --- ", "123456789", "+91 12345", "9876543210123456"]) {
      assert.throws(
        () => updateStudentProfileSchema.parse({ phone: badPhone }),
        `Expected phone=${JSON.stringify(badPhone)} to fail`
      );
    }
  });
});

describe("PB-06: admin student management validation", () => {
  it("parses paginated admin student query filters", () => {
    const parsed = adminListStudentsQuerySchema.parse({
      search: "2023",
      profileCompleted: "true",
      page: "2",
      pageSize: "25",
    });

    assert.equal(parsed.search, "2023");
    assert.equal(parsed.profileCompleted, true);
    assert.equal(parsed.page, 2);
    assert.equal(parsed.pageSize, 25);
  });

  it("requires a reason and at least one profile field on admin PATCH", () => {
    assert.throws(() => adminUpdateStudentSchema.parse({ fullName: "Updated Name" }));
    assert.throws(() => adminUpdateStudentSchema.parse({ reason: "Correction" }));

    const valid = adminUpdateStudentSchema.parse({
      fullName: "Updated Name",
      reason: "Verified spelling against institute records",
    });
    assert.equal(valid.fullName, "Updated Name");
  });
});
