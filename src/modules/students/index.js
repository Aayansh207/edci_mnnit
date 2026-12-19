export {
  calculateProfileCompletion,
  listActiveBranches,
  getStudentProfile,
  upsertStudentProfile,
  listStudentAcademics,
  createStudentAcademic,
  updateStudentAcademic,
} from "./students.service";

export {
  createStudentProfileSchema,
  updateStudentProfileSchema,
  createAcademicSchema,
  updateAcademicSchema,
  QUALIFICATION_TYPES,
  GRADE_SCALES,
  validateScoreAgainstScale,
} from "./students.validation";
