import assert from "node:assert/strict";
import test from "node:test";
import {
  academicToForm,
  buildAcademicPayload,
  EMPTY_ACADEMIC_FORM,
  QUALIFICATION_OPTIONS,
  validateAcademicForm,
} from "../src/features/student/academics-utils.js";
import {
  createAcademicSchema,
  QUALIFICATION_TYPES,
  updateAcademicSchema,
} from "../src/modules/students/students.validation.js";

test("every supported qualification can be created and edited with the student form", () => {
  assert.deepEqual(new Set(QUALIFICATION_OPTIONS.map(({ value }) => value)), new Set(QUALIFICATION_TYPES));
  for (const qualification of QUALIFICATION_TYPES) {
    const form = {
      qualification, institution: "Example College", boardOrUniversity: "Example University",
      passingYear: "2027", backlogs: "0", gradeScale: "CGPA_10", percentageOrCgpa: "8.5",
    };
    assert.deepEqual(validateAcademicForm(form, true, EMPTY_ACADEMIC_FORM), {});
    const saved = createAcademicSchema.parse(buildAcademicPayload(form, EMPTY_ACADEMIC_FORM, true));
    assert.deepEqual(academicToForm(saved), form);
    const edited = { ...form, boardOrUniversity: "New University" };
    const patch = updateAcademicSchema.parse(buildAcademicPayload(edited, form, false));
    assert.deepEqual(patch, { boardOrUniversity: "New University" });
  }
});
