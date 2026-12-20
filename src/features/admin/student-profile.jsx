"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { z } from "zod";
import { ArrowLeft, FileText } from "lucide-react";
import { Action, Badge, DataTable } from "@/components/shared/recruitment-ui";
import { ErrorNotice, LoadingRecords } from "@/components/shared/request-states";
import { fetchAdminStudent } from "./admin-api-service";
import { useAdmin } from "./workspace";
import { formatIST } from "./dates";
import { useAdminRequest } from "./use-admin-request";
import { StudentCorrection } from "./student-correction";

export function StudentProfile({ id, back, options, branchError }) {
  const { base, data, preview, permissions } = useAdmin();
  const [editing, setEditing] = useState(false);
  const load = useCallback((signal) => fetchAdminStudent(id, signal), [id]);
  const valid = z.uuid().safeParse(id).success;
  const result = useAdminRequest(preview || !valid ? null : load);
  const student = preview ? data.students.find((row) => row.id === id) : result.data;
  const backLink = (
    <Link className="text-link inline-flex items-center gap-2" href={back}>
      <ArrowLeft size={16} />
      Back to students
    </Link>
  );

  if (result.loading) return <LoadingRecords />;
  if (!student)
    return (
      <div className="space-y-4">
        {backLink}
        <ErrorNotice
          retry={valid && !preview && result.error?.status !== 404 ? result.retry : undefined}
        >
          {result.error?.message ?? "Student profile unavailable."}
        </ErrorNotice>
      </div>
    );
  const fields = {
    Enrollment: student.enrollmentNumber,
    Email: student.user.email,
    Phone: student.phone,
    Branch: student.branch?.name,
    Batch: student.batchYear,
    Semester: student.currentSemester,
  };
  return (
    <>
      {backLink}
      <section className="panel space-y-6 p-5 sm:p-6">
        <div className="heading">
          <div className="min-w-0 space-y-2">
            <h1 className="break-words">{student.fullName}</h1>
            <div className="flex flex-wrap gap-2">
              <Badge tone={student.profileCompleted ? "green" : "amber"}>
                {student.profileCompleted ? "Profile complete" : "Profile incomplete"}
              </Badge>
              <Badge tone={student.user.accountStatus === "ACTIVE" ? "gray" : "red"}>
                {student.user.accountStatus}
              </Badge>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {permissions.sections.includes("audit-logs") && (
              <Link className="text-link" href={base + "/audit-logs?entityId=" + student.id}>
                View audit log
              </Link>
            )}
            {permissions.correctStudents && !editing && (
              <Action onClick={() => setEditing(true)}>Correct profile</Action>
            )}
          </div>
        </div>
        <dl className="grid gap-5 text-sm sm:grid-cols-2 xl:grid-cols-3">
          {Object.entries(fields).map(([key, value]) => (
            <div key={key} className="min-w-0">
              <dt className="mb-1 text-slate-500">{key}</dt>
              <dd className="break-words font-medium">{value ?? "—"}</dd>
            </div>
          ))}
        </dl>
      </section>
      {editing && permissions.correctStudents && (
        <>
          {branchError}
          <StudentCorrection
            student={student}
            options={options}
            close={() => setEditing(false)}
            reload={result.retry}
          />
        </>
      )}
      <section className="panel">
        <h2 className="p-5">Academic records</h2>
        <DataTable
          rows={student.academics}
          empty="No academic records yet."
          headers={["Qualification", "Institution", "Passing year", "Score", "Backlogs", "Verification"]}
          renderRow={(row) => (
            <>
              <td>{row.qualification.replaceAll("_", " ")}</td>
              <td>
                {row.institution}
                <p className="text-xs text-slate-500">{row.boardOrUniversity}</p>
              </td>
              <td>{row.passingYear}</td>
              <td>
                {row.percentageOrCgpa}
                {row.gradeScale === "CGPA_10" ? " / 10" : "%"}
              </td>
              <td>{row.backlogs}</td>
              <td>
                <Badge tone={row.verificationStatus === "VERIFIED" ? "green" : "amber"}>
                  {row.verificationStatus}
                </Badge>
              </td>
            </>
          )}
        />
      </section>
      <section className="panel">
        <h2 className="p-5">Résumés</h2>
        {!student.resumes.length && (
          <p className="px-5 pb-5 text-sm text-slate-500">No ready résumés.</p>
        )}
        <ul className="divide-y divide-slate-100">
          {student.resumes.map(({ id, title, file, createdAt, isDefault }) => (
            <li key={id} className="flex items-start gap-3 px-5 pb-5 pt-2 text-sm">
              <FileText size={20} className="shrink-0 text-indigo-600" />
              <div className="min-w-0 space-y-1 break-words">
                <p className="font-medium">
                  {title} {isDefault && <Badge>Default</Badge>}
                </p>
                {file && (
                  <p className="text-slate-600">
                    {file.originalName} · {file.mimeType} · {Math.ceil(file.sizeBytes / 1024)} KB
                  </p>
                )}
                <p className="text-xs text-slate-500">{formatIST(createdAt)}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
