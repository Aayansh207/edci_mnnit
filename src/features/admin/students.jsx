"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { Action, Badge, DataTable, Field } from "@/components/shared/recruitment-ui";
import { ErrorNotice, LoadingRecords } from "@/components/shared/request-states";
import { listParams } from "@/lib/pagination";
import { fetchAdminStudentsPage, fetchBranches } from "./admin-api-service";
import { useAdminRequest } from "./use-admin-request";
import { sampleStudentPage, studentQuery } from "./student-directory";
import { StudentProfile } from "./student-profile";
import { studentColumns } from "./table-columns";
import { useAdmin } from "./workspace";

export default function Students({ params }) {
  const { base, data, preview, permissions } = useAdmin();
  const router = useRouter();
  const search = useSearchParams().toString();
  const query = useMemo(() => studentQuery(new URLSearchParams(search)), [search]);
  const id = params?.id;
  const path = base + "/students";
  const branches = useAdminRequest(
    preview || (id && !permissions.correctStudents) ? null : fetchBranches,
  );
  const options = (data?.branches ?? branches.data ?? []).map(({ id, code, name }) => ({
    value: id,
    label: code + " · " + name,
  }));
  const load = useCallback((signal) => fetchAdminStudentsPage(query, signal), [query]);
  const list = useAdminRequest(preview || id || !query ? null : load);

  if (!query)
    return (
      <div className="panel space-y-4 p-6">
        <h1>Student directory</h1>
        <ErrorNotice>Check the filters, pagination and sorting in this link.</ErrorNotice>
        <Link className="text-link" href={path}>
          Reset student filters
        </Link>
      </div>
    );
  const suffix = "?" + listParams(query);
  const branchError = branches.error && (
    <ErrorNotice retry={branches.retry}>Could not load branches. {branches.error.message}</ErrorNotice>
  );
  if (id)
    return <StudentProfile id={id} back={path + suffix} options={options} branchError={branchError} />;

  const { filters, pageSize } = query;
  const page = preview ? sampleStudentPage(data.students, query) : list.data;
  function apply(event) {
    event.preventDefault();
    const next = studentQuery(new URLSearchParams(new FormData(event.currentTarget)));
    if (next) router.replace(path + "?" + listParams({ ...next, sort: query.sort }), { scroll: false });
  }
  function updateQuery(changes) {
    router.replace(path + "?" + listParams({ ...query, ...changes }), { scroll: false });
  }

  return (
    <>
      <div className="heading">
        <h1>Student directory</h1>
        {page && (
          <Badge tone="gray">
            {page.total} {page.total === 1 ? "student" : "students"}
          </Badge>
        )}
      </div>
      {branchError}
      <section className="panel">
        <form
          key={suffix}
          onSubmit={apply}
          className="grid items-end gap-4 border-b border-slate-100 p-5 sm:grid-cols-2 xl:grid-cols-4"
        >
          <Field
            label="Search students"
            name="search"
            placeholder="Name or enrollment number"
            maxLength={100}
            defaultValue={filters.search}
          />
          <Field
            label="Branch"
            name="branchId"
            defaultValue={filters.branchId ?? ""}
            options={[
              { value: "", label: "All branches" },
              ...(filters.branchId && !options.some((option) => option.value === filters.branchId)
                ? [{ value: filters.branchId, label: "Selected branch" }]
                : []),
              ...options,
            ]}
          />
          <Field
            label="Batch year"
            name="batchYear"
            type="number"
            min={2020}
            max={2035}
            placeholder="All batches"
            defaultValue={filters.batchYear}
          />
          <Field
            label="Profile completion"
            name="profileCompleted"
            defaultValue={String(filters.profileCompleted ?? "")}
            options={[
              { value: "", label: "All profiles" },
              { value: "true", label: "Complete" },
              { value: "false", label: "Incomplete" },
            ]}
          />
          <Field
            label="Rows per page"
            name="pageSize"
            defaultValue={pageSize}
            options={[...new Set([4, 10, 20, 50, 100, pageSize])]}
          />
          <div className="flex flex-wrap gap-2 sm:justify-end xl:col-span-3">
            <Action
              secondary
              onClick={(event) => {
                event.currentTarget.form.reset();
                router.replace(path, { scroll: false });
              }}
            >
              Clear
            </Action>
            <Action type="submit">Apply filters</Action>
          </div>
        </form>
        {list.loading && <LoadingRecords />}
        {list.error && <ErrorNotice retry={list.retry}>{list.error.message}</ErrorNotice>}
        {page && (
          <DataTable
            page={page}
            onPageChange={(page) => updateQuery({ page })}
            headers={studentColumns}
            sort={query.sort}
            onSortChange={(sort) => updateQuery({ page: 1, sort })}
            empty="No students found. Try changing the filters."
            renderRow={(student) => (
              <>
                <td>
                  <Link className="text-link" href={path + "/" + student.id + suffix}>
                    {student.fullName}
                  </Link>
                  <p className="mt-1 text-xs text-slate-500">{student.enrollmentNumber}</p>
                </td>
                <td title={student.branch?.name}>{student.branch?.code ?? "—"}</td>
                <td>{student.batchYear}</td>
                <td>{student.currentSemester}</td>
                <td>
                  <Badge tone={student.profileCompleted ? "green" : "amber"}>
                    {student.profileCompleted ? "Complete" : "Incomplete"}
                  </Badge>
                </td>
                <td>
                  <Badge tone={student.user.accountStatus === "ACTIVE" ? "gray" : "red"}>
                    {student.user.accountStatus}
                  </Badge>
                </td>
              </>
            )}
          />
        )}
        {page && page.page > 1 && !page.items.length && (
          <div className="p-4 text-center">
            <Action secondary onClick={() => updateQuery({ page: 1 })}>
              First page
            </Action>
          </div>
        )}
      </section>
    </>
  );
}
