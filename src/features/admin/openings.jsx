"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Action, Badge, DataTable, Dialog, Field } from "@/components/shared/recruitment-ui";
import { ErrorNotice, LoadingRecords } from "@/components/shared/request-states";
import { useAdmin } from "./workspace";
import { istDay } from "./dates";
import { PaginatedSearchSelect } from "./paginated-select";
import { RecordForm, ConfirmAction, Details, Missing, useSaveRecord } from "./records";
import {
  createAdminOpening,
  fetchAdminCompaniesPage,
  fetchAdminOpening,
  fetchAdminOpeningsPage,
  fetchBranches,
  transitionAdminOpening,
  updateAdminOpening,
} from "./admin-api-service";

import { useAdminRequest } from "./use-admin-request";
import { openingColumns } from "./table-columns";
import { useTablePage } from "./use-table-page";
import { companyPage } from "./company-data";
import {
  openingDiff,
  criteriaChanges,
  sampleOpening,
  sampleOpeningsPage,
  employmentTypes,
  workModes,
  sampleOpeningFields,
} from "./opening-data";

function useCompanies(activeOnly = false) {
  const { preview, data } = useAdmin();
  return useCallback(
    ({ page, pageSize, search }, signal) => {
      const query = { page, pageSize, filters: { search, status: activeOnly ? "ACTIVE" : "" } };
      return preview ? companyPage(data.companies, query) : fetchAdminCompaniesPage(query, signal);
    },
    [preview, data, activeOnly],
  );
}
function formatDeadlineDisplay(iso) {
  if (!iso) return "—";
  return `${new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} (IST)`;
}

function OpeningDetail({ id }) {
  const { preview, data } = useAdmin();
  const load = useCallback(
    async (signal) => {
      const [opening, branches] = await Promise.all([
        id === "new" ? null : fetchAdminOpening(id, signal),
        fetchBranches(signal),
      ]);
      return { opening, branches };
    },
    [id],
  );
  const { data: result, error, loading, retry } = useAdminRequest(preview ? null : load);
  if (loading) return <LoadingRecords />;
  if (error) return <ErrorNotice retry={retry}>{error.message}</ErrorNotice>;
  const opening = preview ? sampleOpening(data, id) : result.opening;
  if (id !== "new" && !opening) return <Missing section="openings" />;
  return (
    <OpeningRecord
      opening={opening}
      branches={preview ? data.branches : result.branches}
      reload={retry}
    />
  );
}

function OpeningRecord({ opening, branches, reload }) {
  const { base, permissions, preview, setSaving, notify, fail, saving } = useAdmin();
  const router = useRouter();
  const saveSample = useSaveRecord("openings", opening);
  const existingBranches = (opening?.eligibleBranches ?? []).map((b) => b.id);
  const [selectedBranches, setSelectedBranches] = useState(existingBranches);
  const [companyId, setCompanyId] = useState(opening?.companyId ?? "");
  const [companyLabel, setCompanyLabel] = useState(opening?.company?.name ?? "");
  const [pending, setPending] = useState(null);
  const [editing, setEditing] = useState(!opening);
  const fetchCompanyOptions = useCompanies(true);
  async function executeSave(payload) {
    if (preview) {
      const saved = await saveSample(sampleOpeningFields(payload, opening), "Opening saved.");
      if (saved && opening) setEditing(false);
      return;
    }
    setSaving(true);
    try {
      if (opening) {
        await updateAdminOpening(opening.id, payload);
        notify("Opening updated.");
        reload();
      } else {
        const created = await createAdminOpening(payload);
        notify("Opening created as draft.");
        router.replace(base + "/openings/" + created.id);
      }
    } finally {
      setSaving(false);
    }
  }

  async function transition({ action, targetStatus }) {
    if (preview) {
      const status = targetStatus[0] + targetStatus.slice(1).toLowerCase();
      await saveSample({ status }, "Opening status updated.");
      return;
    }
    setSaving(true);
    try {
      await transitionAdminOpening(opening.id, action);
      notify("Opening status updated.");
    } catch (err) {
      fail(err.message || "Could not update opening status.");
    } finally {
      setSaving(false);
      reload();
    }
  }

  if (editing)
    return (
      <>
        <RecordForm
          title={opening ? "Edit opening" : "New opening"}
          cancel={
            opening
              ? () => {
                  setEditing(false);
                  setSelectedBranches(existingBranches);
                  setCompanyId(opening.companyId);
                  setCompanyLabel(opening.company?.name ?? "");
                }
              : null
          }
          onSave={async (fields) => {
            if (fields.deadline < istDay()) return "Choose a deadline today or later in IST.";
            if (!companyId) {
              return "Choose a company.";
            }

            if (
              opening?.company?.status === "INACTIVE" &&
              companyId === opening.companyId &&
              opening.status === "PUBLISHED"
            )
              return "Choose an active company for this published opening.";
            // Strict batch-year parsing so invalid tokens are never silently dropped
            let batchYears = [];
            if (fields.eligibleBatchYears && fields.eligibleBatchYears.trim() !== "") {
              const tokens = fields.eligibleBatchYears
                .split(",")
                .map((item) => item.trim())
                .filter(Boolean);
              const parsed = [];
              for (const token of tokens) {
                if (!/^\d{4}$/.test(token)) {
                  return `Invalid batch year "${token}". Enter 4-digit years separated by commas.`;
                }
                const year = Number(token);
                if (year < 2000 || year > 2040) {
                  return `Batch year ${year} must be between 2000 and 2040.`;
                }
                parsed.push(year);
              }
              batchYears = [...new Set(parsed)].sort((a, b) => a - b);
            }

            const minSem = fields.minSemester === "" ? null : Number(fields.minSemester);
            const maxSem = fields.maxSemester === "" ? null : Number(fields.maxSemester);
            if (minSem !== null && maxSem !== null && minSem > maxSem) {
              return "Maximum semester must be greater than or equal to minimum semester.";
            }

            const normalizedBranches = [...new Set(selectedBranches)].sort();
            const fullPayload = {
              companyId,
              title: fields.title,
              description: fields.description,
              responsibilities: fields.responsibilities || null,
              qualifications: fields.qualifications || null,
              employmentType: fields.employmentType,
              workMode: fields.workMode,
              location: fields.location || null,
              compensation: fields.compensation || null,
              minCgpa: fields.minCgpa === "" ? null : Number(fields.minCgpa),
              maxBacklogs: fields.maxBacklogs === "" ? null : Number(fields.maxBacklogs),
              eligibleBatchYears: batchYears,
              eligibleBranchIds: normalizedBranches,
              minSemester: minSem,
              maxSemester: maxSem,
              deadline: fields.deadline,
              vacancies: fields.vacancies === "" ? null : Number(fields.vacancies),
              additionalInstructions: fields.additionalInstructions || null,
            };

            if (!opening) {
              return executeSave(fullPayload);
            }

            const diff = openingDiff(opening, fullPayload);
            if (!Object.keys(diff).length) return "Change at least one field before saving.";
            const changes = criteriaChanges(opening, diff, branches);
            if (changes.length) {
              setPending({ payload: diff, changes });
              return;
            }
            return executeSave(diff);
          }}
        >
          <Field
            label="Title"
            name="title"
            minLength={2}
            maxLength={160}
            defaultValue={opening?.title || ""}
            required
          />
          <PaginatedSearchSelect
            label="Company"
            name="companyId"
            required
            value={companyId}
            selectedLabel={companyLabel}
            fetchPage={fetchCompanyOptions}
            getOptionLabel={(c) => (c.status === "ACTIVE" ? c.name : `${c.name} (Inactive)`)}
            getOptionMeta={(c) => [c.industry, c.location].filter(Boolean).join(" · ")}
            placeholder="Search companies by name or industry"
            emptyText="No companies match your search."
            onChange={(nextId, item) => {
              setCompanyId(nextId);
              setCompanyLabel(
                item ? (item.status === "ACTIVE" ? item.name : `${item.name} (Inactive)`) : "",
              );
            }}
          />
          <Field
            label="Description"
            name="description"
            minLength={5}
            maxLength={10000}
            multiline
            rows={4}
            defaultValue={opening?.description || ""}
            required
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Employment type"
              name="employmentType"
              options={employmentTypes}
              defaultValue={opening?.employmentType || "INTERN"}
            />
            <Field
              label="Work mode"
              name="workMode"
              options={workModes}
              defaultValue={opening?.workMode || "ONSITE"}
            />
            <Field label="Location" name="location" defaultValue={opening?.location || ""} />
            <Field label="Compensation" name="compensation" defaultValue={opening?.compensation || ""} />
            <Field
              label="Deadline (end of day IST)"
              name="deadline"
              type="date"
              required
              min={istDay()}
              defaultValue={opening ? istDay(opening.deadline) : ""}
            />
            <Field
              label="Vacancies"
              name="vacancies"
              type="number"
              min={1}
              defaultValue={opening?.vacancies ?? ""}
            />
            <Field
              label="Minimum CGPA"
              name="minCgpa"
              type="number"
              step="0.01"
              min={0}
              max={10}
              defaultValue={opening?.minCgpa ?? ""}
            />
            <Field
              label="Maximum backlogs"
              name="maxBacklogs"
              type="number"
              min={0}
              defaultValue={opening?.maxBacklogs ?? ""}
            />
            <Field
              label="Minimum semester"
              name="minSemester"
              type="number"
              min={1}
              max={10}
              defaultValue={opening?.minSemester ?? ""}
            />
            <Field
              label="Maximum semester"
              name="maxSemester"
              type="number"
              min={1}
              max={10}
              defaultValue={opening?.maxSemester ?? ""}
            />
          </div>
          <Field
            label="Eligible batch years (comma-separated, e.g. 2026, 2027)"
            name="eligibleBatchYears"
            defaultValue={(opening?.eligibleBatchYears || []).join(", ")}
          />
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-700">
              Eligible branches (leave all unchecked to allow all branches)
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {branches.map((branch) => {
                const checked = selectedBranches.includes(branch.id);
                return (
                  <label key={branch.id} className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(event) => {
                        setSelectedBranches((prev) =>
                          event.target.checked
                            ? [...prev, branch.id]
                            : prev.filter((item) => item !== branch.id),
                        );
                      }}
                    />
                    {branch.code} — {branch.name}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <Field
            label="Responsibilities"
            name="responsibilities"
            multiline
            rows={3}
            defaultValue={opening?.responsibilities || ""}
          />
          <Field
            label="Qualifications"
            name="qualifications"
            multiline
            rows={3}
            defaultValue={opening?.qualifications || ""}
          />
          <Field
            label="Additional instructions"
            name="additionalInstructions"
            multiline
            rows={2}
            defaultValue={opening?.additionalInstructions || ""}
          />
        </RecordForm>

        {pending && (
          <Dialog title="Review eligibility changes" close={() => setPending(null)}>
            <p className="text-sm text-slate-600">
              {opening.applicationsCount ?? 0} applications on file. Existing application snapshots will
              be preserved.
            </p>
            <dl className="my-4 divide-y text-sm">
              {pending.changes.map(({ label, before, after }) => (
                <div key={label} className="py-3">
                  <dt className="font-medium">{label}</dt>
                  <dd className="break-words">
                    {before} → {after}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="flex justify-end gap-2">
              <Action secondary disabled={saving} onClick={() => setPending(null)}>
                Cancel
              </Action>
              <Action
                disabled={saving}
                onClick={async () => {
                  setPending(null);
                  try {
                    await executeSave(pending.payload);
                  } catch (err) {
                    fail([err.message, ...Object.values(err.fields ?? {})].join(" "));
                  }
                }}
              >
                Confirm update
              </Action>
            </div>
          </Dialog>
        )}
      </>
    );
  const branchSummary = opening.eligibleBranches?.length
    ? opening.eligibleBranches.map((b) => b.code).join(", ")
    : "All branches";
  const batchSummary = opening.eligibleBatchYears?.length
    ? opening.eligibleBatchYears.join(", ")
    : "All batches";

  return (
    <Details
      title={opening.title}
      back={base + "/openings"}
      fields={{
        Company: opening.company?.name || "—",
        Status: opening.status,
        Type: opening.employmentType.replaceAll("_", " "),
        Mode: opening.workMode,
        Location: opening.location || "Not specified",
        Compensation: opening.compensation || "Not specified",
        Vacancies: opening.vacancies ?? "Not specified",
        Deadline: formatDeadlineDisplay(opening.deadline),
        "Minimum CGPA": opening.minCgpa ?? "None",
        "Maximum backlogs": opening.maxBacklogs ?? "No cap",
        "Semester range":
          opening.minSemester || opening.maxSemester
            ? `${opening.minSemester ?? 1} – ${opening.maxSemester ?? 10}`
            : "Any",
        "Eligible branches": branchSummary,
        "Eligible batches": batchSummary,
        Description: opening.description,
        Responsibilities: opening.responsibilities || "None",
        Qualifications: opening.qualifications || "None",
        "Additional instructions": opening.additionalInstructions || "None",
      }}
    >
      {permissions.manageOpenings && !["CLOSED", "ARCHIVED"].includes(opening.status) && (
        <Action onClick={() => setEditing(true)}>Edit opening</Action>
      )}
      <Link
        className="text-link inline-flex min-h-10 items-center px-2 text-sm font-medium"
        href={`${base}/applications?openingId=${encodeURIComponent(opening.id)}&openingTitle=${encodeURIComponent(opening.title)}`}
      >
        AI Rank applicants ({opening.applicationsCount ?? 0})
      </Link>
      {(opening.allowedActions || [])
        .filter(
          ({ action }) => permissions.manageOpenings && (action !== "archive" || permissions.archive),
        )

        .map((item) => (
          <ConfirmAction
            key={item.action}
            label={item.label}
            subject={opening.title}
            confirm={() => transition(item)}
          />
        ))}
    </Details>
  );
}

export default function Openings({ params }) {
  const { base, permissions, preview, data } = useAdmin();
  const [filters, setFilters] = useState({});
  const { pageNumber, setPageNumber, sort, changeSort } = useTablePage();
  const fetchCompanyOptions = useCompanies();
  const id = params?.id;
  const query = useMemo(
    () => ({ page: pageNumber, pageSize: 8, sort, filters: { ...filters, search: filters.search?.trim() } }),
    [filters, pageNumber, sort],
  );
  const load = useCallback((signal) => fetchAdminOpeningsPage(query, signal), [query]);
  const { data: result, loading, error, retry } = useAdminRequest(preview || id ? null : load);
  if (id) return <OpeningDetail key={id} id={id} />;
  const pageData = preview ? sampleOpeningsPage(data, query) : result;
  function change(name, value) {
    setFilters((prev) => ({ ...prev, [name]: value }));
    setPageNumber(1);
  }
  return (
    <>
      <div className="heading">
        <h1>Openings</h1>
        {permissions.create.includes("openings") && (
          <Link className="create" href={base + "/openings/new"}>
            New opening
          </Link>
        )}
      </div>
      {error && <ErrorNotice retry={retry}>{error.message}</ErrorNotice>}
      <section className="panel">
        <div className="grid items-end gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
          <Field
            label="Search openings"
            placeholder="Title, company or location"
            maxLength={120}
            value={filters.search ?? ""}
            onChange={(e) => change("search", e.target.value)}
          />
          <PaginatedSearchSelect
            label="Company"
            allLabel="All companies"
            value={filters.companyId ?? ""}
            onChange={(id) => change("companyId", id)}
            fetchPage={fetchCompanyOptions}
          />
          <Field
            label="Status"
            options={[
              { value: "", label: "All" },
              { value: "DRAFT", label: "Draft" },
              { value: "PUBLISHED", label: "Published" },
              { value: "PAUSED", label: "Paused" },
              { value: "CLOSED", label: "Closed" },
              { value: "ARCHIVED", label: "Archived" },
            ]}
            value={filters.status ?? ""}
            onChange={(e) => change("status", e.target.value)}
          />
          <Field
            label="Employment type"
            options={[{ value: "", label: "All types" }, ...employmentTypes]}
            value={filters.employmentType ?? ""}
            onChange={(e) => change("employmentType", e.target.value)}
          />
          <Field
            label="Work mode"
            options={[{ value: "", label: "All modes" }, ...workModes]}
            value={filters.workMode ?? ""}
            onChange={(e) => change("workMode", e.target.value)}
          />
          <Action
            secondary
            onClick={() => {
              setPageNumber(1);
              setFilters({});
            }}
          >
            Clear filters
          </Action>
        </div>
        {loading ? (
          <div className="p-5">
            <LoadingRecords />
          </div>
        ) : (
          pageData && (
            <DataTable
              headers={openingColumns}
              sort={sort}
              onSortChange={changeSort}
              page={pageData}
              onPageChange={setPageNumber}
              renderRow={(o) => (
                <>
                  <td>
                    <Link className="text-link" href={base + "/openings/" + o.id}>
                      {o.title}
                    </Link>
                  </td>
                  <td>{o.company?.name || "—"}</td>
                  <td>{o.employmentType.replaceAll("_", " ")}</td>
                  <td>{o.workMode}</td>
                  <td>{formatDeadlineDisplay(o.deadline)}</td>
                  <td>{o.applicationsCount ?? 0}</td>
                  <td>
                    <Badge
                      tone={o.status === "PUBLISHED" ? "green" : o.status === "DRAFT" ? "amber" : "gray"}
                    >
                      {o.status}
                    </Badge>
                  </td>
                </>
              )}
            />
          )
        )}
      </section>
    </>
  );
}
