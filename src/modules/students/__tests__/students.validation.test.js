import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createAcademicSchema,
  updateAcademicSchema,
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
});
