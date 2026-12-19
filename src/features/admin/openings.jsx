"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Action, Badge, DataTable, Dialog, Field } from "@/components/shared/recruitment-ui";
import { ErrorNotice, LoadingRecords } from "@/components/shared/request-states";
import { useAdmin } from "./workspace";
import { localDate } from "./dates";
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

function PreviewOpening({ opening }) {
  const { base, data, permissions } = useAdmin();
  const [editing, setEditing] = useState(!opening);

  const save = useSaveRecord("openings", opening);

  const choices = data.companies
    .filter((c) => c.active || c.id === opening?.companyId)
    .map((c) => ({ label: c.name, value: c.id }));
  if (editing)
    return (
      <RecordForm
        title={opening ? "Edit opening" : "New opening"}
        cancel={opening ? () => setEditing(false) : null}
        onSave={async (fields) => {
          if (!data.companies.find((c) => c.id === fields.companyId)?.active)
            return "Choose an active company.";
          if (
            (await save({ status: opening?.status || "Draft", ...fields }, "Opening saved.")) &&
            opening
          )
            setEditing(false);
        }}
      >
        <Field label="Title" name="title" defaultValue={opening?.title} required />
        <Field
          label="Company"
          name="companyId"
          options={[{ value: "", label: "Choose a company" }, ...choices]}
          defaultValue={opening?.companyId}
          required
        />
        <Field
          label="Description"
          name="description"
          multiline
          rows={4}
          defaultValue={opening?.description}
          required
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Employment type"
            name="type"
            options={["Internship", "Full-time", "Part-time"]}
            defaultValue={opening?.type}
          />
          <Field
            label="Work mode"
            name="mode"
            options={["On-site", "Hybrid", "Remote"]}
            defaultValue={opening?.mode}
          />
          <Field label="Location" name="location" required defaultValue={opening?.location} />
          <Field
            label="Deadline"
            name="deadline"
            type="date"
            required
            min={localDate(new Date())}
            defaultValue={opening?.deadline}
          />
        </div>
        <Field
          label="Eligibility criteria"
          name="eligibility"
          required
          multiline
          defaultValue={opening?.eligibility}
        />
      </RecordForm>
    );
  return (
    <Details
      title={opening.title}
      back={base + "/openings"}
      fields={{
        Company: opening.company,
        Status: opening.status,
        Description: opening.description,
        Type: opening.type,
        Mode: opening.mode,
        Location: opening.location,
        Deadline: opening.deadline,
        Eligibility: opening.eligibility,
      }}
    >
      {permissions.manageOpenings && !["Closed", "Archived"].includes(opening.status) && (
        <Action onClick={() => setEditing(true)}>Edit opening</Action>
      )}
      {opening.allowedActions
        .filter(
          ({ label }) => permissions.manageOpenings && (label !== "Archive" || permissions.archive)
        )
        .map(({ label, status }) => (
          <ConfirmAction
            key={label}
            label={label}
            subject={opening.title}
            confirm={() => save({ status }, "Opening status updated.")}
          />
        ))}
    </Details>
  );
}

function PreviewOpenings({ params }) {
  const { base, data, permissions } = useAdmin();
  const [status, setStatus] = useState("All");
  const id = params?.id;
  if (id) {
    const opening = data.openings.find((o) => o.id === id);
    if (!opening && id !== "new") return <Missing section="openings" />;
    return <PreviewOpening key={id} opening={opening} />;
  }
  const rows = data.openings.filter((o) => status === "All" || status === o.status);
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
      <section className="panel">
        <div className="max-w-xs p-5">
          <Field
            label="Status"
            options={["All", ...data.openingStatuses]}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          />
        </div>
        <DataTable
          key={status}
          headers={["Title", "Company", "Type", "Deadline", "Status"]}
          rows={rows}
          renderRow={(o) => (
            <>
              <td>
                <Link className="text-link" href={base + "/openings/" + o.id}>
                  {o.title}
                </Link>
              </td>
              <td>{o.company}</td>
              <td>{o.type}</td>
              <td>{o.deadline}</td>
              <td>
                <Badge
                  tone={o.status === "Published" ? "green" : o.status === "Draft" ? "amber" : "gray"}
                >
                  {o.status}
                </Badge>
              </td>
            </>
          )}
        />
      </section>
    </>
  );
}

function formatDateInput(iso) {
  if (!iso) return "";
  // Format in institute timezone (Asia/Kolkata) so date-only IST deadlines round-trip accurately
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function formatDeadlineDisplay(iso) {
  if (!iso) return "—";
  return `${new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} (IST)`;
}

function arraysEqualSorted(a = [], b = []) {
  const left = [...new Set(a)].sort();
  const right = [...new Set(b)].sort();
  return left.length === right.length && left.every((val, idx) => val === right[idx]);
}

function LiveOpeningDetail({ id }) {
  const { base, permissions, setSaving, notify, fail } = useAdmin();
  const router = useRouter();
  const isNew = id === "new";
  const [opening, setOpening] = useState(null);
  const [branches, setBranches] = useState([]);
  const [selectedBranches, setSelectedBranches] = useState([]);
  const [companyId, setCompanyId] = useState("");
  const [companyLabel, setCompanyLabel] = useState("");
  const [pendingClearConfirm, setPendingClearConfirm] = useState(null);
  const [editing, setEditing] = useState(isNew);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchCompanyOptions = useCallback(
    ({ page, pageSize, search }, signal) =>
      fetchAdminCompaniesPage({ page, pageSize, filters: { search } }, signal),
    []
  );

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError("");
      try {
        const [openingRes, branchesRes] = await Promise.all([
          isNew ? Promise.resolve(null) : fetchAdminOpening(id, signal),
          fetchBranches(signal),
        ]);
        setOpening(openingRes);
        setBranches(branchesRes || []);
        if (openingRes) {
          setSelectedBranches((openingRes.eligibleBranches || []).map((b) => b.id));
          setCompanyId(openingRes.companyId || "");
          setCompanyLabel(
            openingRes.company
              ? openingRes.company.status === "ACTIVE"
                ? openingRes.company.name
                : `${openingRes.company.name} (Inactive)`
              : ""
          );
        }
      } catch (err) {
        if (err?.name === "AbortError") return;
        setError(err?.message || "Could not load opening details.");
      } finally {
        setLoading(false);
      }
    },
    [id, isNew]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const executeSave = useCallback(
    async (payload) => {
      setSaving(true);
      try {
        if (opening) {
          if (Object.keys(payload).length === 0) {
            setEditing(false);
            return "";
          }
          const updated = await updateAdminOpening(opening.id, payload);
          setOpening(updated);
          setSelectedBranches((updated.eligibleBranches || []).map((b) => b.id));
          setCompanyId(updated.companyId || "");
          setCompanyLabel(
            updated.company
              ? updated.company.status === "ACTIVE"
                ? updated.company.name
                : `${updated.company.name} (Inactive)`
              : ""
          );
          setEditing(false);
          notify("Opening updated.");
        } else {
          const created = await createAdminOpening(payload);
          notify("Opening created as draft.");
          router.replace(base + "/openings/" + created.id);
        }
      } catch (err) {
        fail(err?.message || "Unable to save opening.");
        return err?.message || "Unable to save opening.";
      } finally {
        setSaving(false);
      }
      return "";
    },
    [base, fail, notify, opening, router, setSaving]
  );

  if (loading) return <LoadingRecords />;
  if (error) return <ErrorNotice retry={() => load()}>{error}</ErrorNotice>;
  if (!isNew && !opening) return <Missing section="openings" />;

  if (editing) {
    return (
      <>
        <RecordForm
          title={opening ? "Edit opening" : "New opening"}
          cancel={
            opening
              ? () => {
                  setEditing(false);
                  setSelectedBranches((opening.eligibleBranches || []).map((b) => b.id));
                  setCompanyId(opening.companyId || "");
                  setCompanyLabel(
                    opening.company
                      ? opening.company.status === "ACTIVE"
                        ? opening.company.name
                        : `${opening.company.name} (Inactive)`
                      : ""
                  );
                }
              : null
          }
          onSave={async (fields) => {
            if (!companyId) {
              return "Choose a company.";
            }

            // Strict batch-year parsing so invalid tokens are never silently dropped
            let batchYears = [];
            if (fields.eligibleBatchYears && fields.eligibleBatchYears.trim() !== "") {
              const tokens = fields.eligibleBatchYears.split(",").map((item) => item.trim()).filter(Boolean);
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

            // Build minimal diff payload so untouched fields (including criteria arrays) are omitted
            const diff = {};
            const scalarKeys = [
              "companyId",
              "title",
              "description",
              "responsibilities",
              "qualifications",
              "employmentType",
              "workMode",
              "location",
              "compensation",
              "minCgpa",
              "maxBacklogs",
              "minSemester",
              "maxSemester",
              "vacancies",
              "additionalInstructions",
            ];
            for (const key of scalarKeys) {
              const current = opening[key] ?? null;
              if (fullPayload[key] !== current) {
                diff[key] = fullPayload[key];
              }
            }
            if (fullPayload.deadline !== formatDateInput(opening.deadline)) {
              diff.deadline = fullPayload.deadline;
            }
            const existingYears = opening.eligibleBatchYears || [];
            if (!arraysEqualSorted(fullPayload.eligibleBatchYears, existingYears)) {
              diff.eligibleBatchYears = fullPayload.eligibleBatchYears;
            }
            const existingBranchIds = (opening.eligibleBranches || []).map((b) => b.id);
            if (!arraysEqualSorted(fullPayload.eligibleBranchIds, existingBranchIds)) {
              diff.eligibleBranchIds = fullPayload.eligibleBranchIds;
            }

            const clearingBranches =
              existingBranchIds.length > 0 &&
              diff.eligibleBranchIds !== undefined &&
              diff.eligibleBranchIds.length === 0;
            const clearingYears =
              existingYears.length > 0 &&
              diff.eligibleBatchYears !== undefined &&
              diff.eligibleBatchYears.length === 0;

            if (clearingBranches || clearingYears) {
              setPendingClearConfirm({
                payload: diff,
                impacts: [
                  clearingBranches ? "All active branches will become eligible." : null,
                  clearingYears ? "All graduation batch years will become eligible." : null,
                ].filter(Boolean),
              });
              return "";
            }

            return executeSave(diff);
          }}
        >
          <Field label="Title" name="title" defaultValue={opening?.title || ""} required />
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
                item
                  ? item.status === "ACTIVE"
                    ? item.name
                    : `${item.name} (Inactive)`
                  : ""
              );
            }}
          />
          <Field
            label="Description"
            name="description"
            multiline
            rows={4}
            defaultValue={opening?.description || ""}
            required
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Employment type"
              name="employmentType"
              options={[
                { value: "INTERN", label: "Internship" },
                { value: "FULL_TIME", label: "Full-time" },
                { value: "PART_TIME", label: "Part-time" },
                { value: "CONTRACT", label: "Contract" },
              ]}
              defaultValue={opening?.employmentType || "INTERN"}
            />
            <Field
              label="Work mode"
              name="workMode"
              options={[
                { value: "ONSITE", label: "On-site" },
                { value: "HYBRID", label: "Hybrid" },
                { value: "REMOTE", label: "Remote" },
              ]}
              defaultValue={opening?.workMode || "ONSITE"}
            />
            <Field label="Location" name="location" defaultValue={opening?.location || ""} />
            <Field label="Compensation" name="compensation" defaultValue={opening?.compensation || ""} />
            <Field
              label="Deadline (end of day IST)"
              name="deadline"
              type="date"
              required
              min={localDate(new Date())}
              defaultValue={formatDateInput(opening?.deadline)}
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
                            : prev.filter((item) => item !== branch.id)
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
        {pendingClearConfirm && (
          <Dialog
            title="Confirm eligibility widening"
            close={() => setPendingClearConfirm(null)}
          >
            <p className="mb-3 text-sm text-slate-700">
              Clearing these restrictions will widen who qualifies for this opening:
            </p>
            <ul className="mb-5 list-disc space-y-1 pl-5 text-sm font-medium text-amber-900">
              {pendingClearConfirm.impacts.map((impact) => (
                <li key={impact}>{impact}</li>
              ))}
            </ul>
            <div className="flex justify-end gap-3">
              <Action secondary onClick={() => setPendingClearConfirm(null)}>
                Cancel
              </Action>
              <Action
                onClick={async () => {
                  const payload = pendingClearConfirm.payload;
                  setPendingClearConfirm(null);
                  await executeSave(payload);
                }}
              >
                Confirm update
              </Action>
            </div>
          </Dialog>
        )}
      </>
    );
  }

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
      {(opening.allowedActions || [])
        .filter(
          ({ action }) => permissions.manageOpenings && (action !== "archive" || permissions.archive)
        )
        .map(({ action, label }) => (
          <ConfirmAction
            key={action}
            label={label}
            subject={opening.title}
            confirm={async () => {
              setSaving(true);
              try {
                const updated = await transitionAdminOpening(opening.id, action);
                setOpening(updated);
                notify(`Opening ${label.toLowerCase()}d.`);
              } catch (err) {
                fail(err?.message || "Could not update opening status.");
              } finally {
                setSaving(false);
              }
            }}
          />
        ))}
    </Details>
  );
}

function LiveOpenings({ params }) {
  const { base, permissions } = useAdmin();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [pageNumber, setPageNumber] = useState(1);
  const [pageData, setPageData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const id = params?.id;

  const load = useCallback(
    async (signal) => {
      if (id) return;
      setLoading(true);
      setError("");
      try {
        const result = await fetchAdminOpeningsPage(
          {
            page: pageNumber,
            pageSize: 8,
            filters: { search: search.trim(), status },
          },
          signal
        );
        setPageData(result);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setError(err?.message || "Could not load openings.");
      } finally {
        setLoading(false);
      }
    },
    [id, pageNumber, search, status]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (id) return <LiveOpeningDetail key={id} id={id} />;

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
      {error && <ErrorNotice retry={() => load()}>{error}</ErrorNotice>}
      <section className="panel">
        <div className="heading p-5">
          <Field
            label="Search openings"
            placeholder="Title, company or location"
            value={search}
            onChange={(e) => {
              setPageNumber(1);
              setSearch(e.target.value);
            }}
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
            value={status}
            onChange={(e) => {
              setPageNumber(1);
              setStatus(e.target.value);
            }}
          />
        </div>
        {loading ? (
          <div className="p-5">
            <LoadingRecords />
          </div>
        ) : (
          pageData && (
            <DataTable
              headers={["Title", "Company", "Type", "Deadline", "Applications", "Status"]}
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

export default function Openings({ params }) {
  const { preview } = useAdmin();
  return preview ? <PreviewOpenings params={params} /> : <LiveOpenings params={params} />;
}
