import { ApiError } from "../../lib/api-client.js";
import { permissionsFor } from "./permissions.js";
import { studentCorrection } from "./student-directory.js";
import { sampleCorrectionLog } from "./sample-audit.js";

export const sampleBranches = [
  { id: "00000001-1111-4111-8111-000000000001", code: "CSE", name: "Computer Science and Engineering" },
  {
    id: "00000001-1111-4111-8111-000000000002",
    code: "ECE",
    name: "Electronics and Communication Engineering",
  },
  { id: "00000001-1111-4111-8111-000000000003", code: "ME", name: "Mechanical Engineering" },
];

export function sampleStudents(applications) {
  return applications.map((app, index) => {
    const branch = sampleBranches.find((item) => item.code === app.branch);
    const id = "00000002-1111-4111-8111-" + String(index + 1).padStart(12, "0");
    return {
      id,
      branch,
      branchId: branch.id,
      enrollmentNumber: app.enrollment,
      fullName: app.name,
      batchYear: Number(app.batch),
      currentSemester: app.semester,
      profileCompleted: index !== 5,
      phone: "00000000" + String(index).padStart(2, "0"),
      user: { email: app.email, accountStatus: index === 8 ? "DISABLED" : "ACTIVE" },
      academics:
        index === 5
          ? []
          : [
              {
                id: "academic-" + index,
                qualification: "UG",
                institution: "MNNIT Allahabad",
                boardOrUniversity: "MNNIT Allahabad",
                passingYear: Number(app.batch),
                percentageOrCgpa: app.cgpa,
                gradeScale: "CGPA_10",
                backlogs: app.backlogs,
                verificationStatus: index === 6 ? "PENDING" : "VERIFIED",
              },
            ],
      resumes: app.resume
        ? [
            {
              id: "resume-" + index,
              title: "Campus placements",
              isDefault: true,
              createdAt: new Date().toISOString(),
              file: { originalName: "Resume.pdf", mimeType: "application/pdf", sizeBytes: 126408 },
            },
          ]
        : [],
    };
  });
}

export function correctSampleStudent(records, { role, id, fields }) {
  if (!permissionsFor(role).correctStudents) throw new ApiError("Access restricted.", 403);
  const student = records.students.find((row) => row.id === id);
  if (!student) throw new ApiError("Student unavailable.", 404);
  const result = studentCorrection(student, fields);
  if (!result.success) throw new ApiError("Check the correction and reason.", 422);
  const { reason, ...changes } = result.data;
  const branch = records.branches.find((item) => item.id === (changes.branchId ?? student.branchId));
  if (!branch) throw new ApiError("Choose an active branch.", 422);
  if (
    records.students.some((row) => row.id !== id && row.enrollmentNumber === changes.enrollmentNumber)
  ) {
    throw new ApiError("This enrollment number is already in use.", 409);
  }
  const updated = { ...student, ...changes, branch };
  const students = records.students.map((row) => (row.id === id ? updated : row));
  const entry = sampleCorrectionLog(role, student, changes, reason);
  return { next: { ...records, students, auditLogs: [entry, ...records.auditLogs] }, record: updated };
}
