import {
  adminListStudentsQuerySchema,
  adminUpdateStudentSchema,
} from "../../modules/students/students.validation.js";
import { localPage } from "../../lib/pagination.js";
import { sortFields } from "../../lib/table-sort.js";
import { studentColumns } from "./table-columns.js";

export const profileLabels = {
  fullName: "Full name",
  enrollmentNumber: "Enrollment number",
  phone: "Phone",
  branchId: "Branch",
  batchYear: "Batch year",
  currentSemester: "Semester",
};

export function studentQuery(params) {
  const values = Object.fromEntries([...params].filter(([, value]) => value.trim()));
  const { sortBy, sortDirection, ...paramsWithoutSort } = values;
  const result = adminListStudentsQuerySchema.safeParse({ pageSize: 10, ...paramsWithoutSort });
  if (!result.success) return null;
  const { page, pageSize, ...filters } = result.data;
  if (!sortBy && !sortDirection) return { page, pageSize, filters };
  if (!sortFields(studentColumns).includes(sortBy) || !["asc", "desc"].includes(sortDirection))
    return null;
  return { page, pageSize, filters, sort: { field: sortBy, direction: sortDirection } };
}

export function sampleStudentPage(students, query) {
  const { search, branchId, batchYear, profileCompleted } = query.filters;
  const rows = students.filter(
    (student) =>
      (!branchId || student.branchId === branchId) &&
      (!batchYear || student.batchYear === batchYear) &&
      (profileCompleted === undefined || student.profileCompleted === profileCompleted) &&
      (!search ||
        [student.fullName, student.enrollmentNumber].some((value) =>
          value.toLowerCase().includes(search.toLowerCase()),
        )),
  );
  return localPage(rows, query, studentColumns);
}

// Compare normalized values so formatting alone cannot generate a correction.
export function changedFields(student, draft) {
  const changes = {};
  for (const key of Object.keys(profileLabels)) {
    if (!Object.hasOwn(draft, key)) continue;
    const value = String(draft[key] ?? "").trim();
    const numeric = key === "batchYear" || key === "currentSemester";
    if (numeric && value && Number(value) === student[key]) continue;
    if (value !== String(student[key] ?? "").trim()) changes[key] = value;
  }
  return changes;
}

export function studentCorrection(student, draft) {
  return adminUpdateStudentSchema.safeParse({ ...changedFields(student, draft), reason: draft.reason });
}
