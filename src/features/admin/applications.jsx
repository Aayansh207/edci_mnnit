"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Action, Badge, DataTable, Field, Dialog } from "@/components/shared/recruitment-ui";
import { ErrorNotice, LoadingRecords } from "@/components/shared/request-states";
import { useAdmin } from "./workspace";
import { Missing } from "./records";
import { PaginatedSearchSelect } from "./paginated-select";
import { ApplicationProfile, Eligibility } from "./application-profile";
import {
  bulkAdminApplicationAction,
  fetchAdminApplication,
  fetchAdminApplicationsPage,
  fetchAdminCompaniesPage,
  fetchAdminOpeningsPage,
  fetchBranches,
} from "./admin-api-service";
import { APPLICATION_STATUS_VALUES, ELIGIBILITY_STATUS_VALUES } from "@/modules/applications/applications.constants";

function PreviewReview({ records, clear }) {
  const { save, permissions, saving } = useAdmin();
  const [action, setAction] = useState("");
  const [results, setResults] = useState([]);
  const choices = [...new Set(records.flatMap((record) => record.allowedActions))].filter(
    (action) => action !== "Select" || permissions.finalSelection
  );
  async function apply() {
    const ids = records.map((row) => row.id);
    setAction("");
    const result = await save({ type: "review", ids, action });
    if (!result) return;
    setResults(result.results);
    clear?.();
  }
  return (
    <>
      {records.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {clear && <strong className="mr-2 text-sm">{records.length} selected</strong>}
          {choices.length ? (
            choices.map((label) => (
              <Action disabled={saving} key={label} secondary onClick={() => setAction(label)}>
                {label}
              </Action>
            ))
          ) : (
            <p className="text-sm">No further actions available.</p>
          )}
        </div>
      )}
      {action && (
        <Dialog close={() => setAction("")} title={action + " — " + records.length + " selected"}>
          <ul className="mb-5 max-h-48 space-y-2 overflow-auto text-sm">
            {records.map((record) => (
              <li key={record.id} className="flex flex-wrap justify-between gap-2">
                <span>{record.name}</span>
                <span className="text-slate-500">{record.status}</span>
              </li>
            ))}
          </ul>
          <div className="flex justify-end gap-3">
            <Action secondary onClick={() => setAction("")}>
              Cancel
            </Action>
            <Action onClick={apply}>Confirm</Action>
          </div>
        </Dialog>
      )}
      {!!results.length && (
        <Dialog close={() => setResults([])} title="Review results">
          <ul className="space-y-3 text-sm">
            {results.map((item) => (
              <li key={item.id}>
                {item.name} ·{" "}
                <span className={item.failure ? "text-rose-700" : "text-emerald-700"}>
                  {item.failure || "Updated to " + item.status}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-5">
            <Action onClick={() => setResults([])}>Done</Action>
          </div>
        </Dialog>
      )}
    </>
  );
}

const previewFilters = {
  company: "Company",
  opening: "Opening",
  branch: "Branch",
  batch: "Batch",
  status: "Status",
  eligibility: "Eligibility",
};

function PreviewApplications({ params }) {
  const { base, data } = useAdmin();
  const [values, setValues] = useState({});
  const [selection, setSelection] = useState([]);
  const rows = data.applications;
  if (params?.id) {
    const app = rows.find((item) => item.id === params.id);
    return app ? (
      <ApplicationProfile key={app.id} app={app}>
        <PreviewReview records={[app]} />
      </ApplicationProfile>
    ) : (
      <Missing section="applications" />
    );
  }
  const visible = rows.filter((row) =>
    Object.entries(values).every(([key, value]) => !value || row[key] === value)
  );
  function filter(key, value) {
    setSelection([]);
    setValues({ ...values, [key]: value });
  }
  const checkbox = (
    <input
      type="checkbox"
      aria-label="Select all matching applications"
      checked={!!visible.length && selection.length === visible.length}
      onChange={(event) => setSelection(event.target.checked ? visible.map((row) => row.id) : [])}
    />
  );
  return (
    <>
      <div className="heading">
        <h1>Applications</h1>
        <Action
          secondary
          onClick={() => {
            setSelection([]);
            setValues({});
          }}
        >
          Clear filters
        </Action>
      </div>
      <section className="panel">
        <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-4">
          {Object.entries(previewFilters).map(([key, label]) => (
            <Field
              key={key}
              label={label}
              options={[{ value: "", label: "All" }, ...new Set(rows.map((row) => row[key]))]}
              value={values[key] || ""}
              onChange={(event) => filter(key, event.target.value)}
            />
          ))}
          <Field
            type="date"
            label="Submitted on"
            value={values.date || ""}
            onChange={(event) => filter("date", event.target.value)}
          />
        </div>
        <div className={selection.length ? "px-5 pb-5" : ""}>
          <PreviewReview
            records={visible.filter((row) => selection.includes(row.id))}
            clear={() => setSelection([])}
          />
        </div>
        <DataTable
          key={JSON.stringify(values)}
          headers={[checkbox, "Applicant", "Opening", "Eligibility", "Status", "Submitted"]}
          rows={visible}
          renderRow={(row) => (
            <>
              <td>
                <input
                  type="checkbox"
                  aria-label={"Select " + row.name}
                  checked={selection.includes(row.id)}
                  onChange={(event) =>
                    setSelection(
                      event.target.checked
                        ? [...selection, row.id]
                        : selection.filter((id) => id !== row.id)
                    )
                  }
                />
              </td>
              <td>
                <Link className="text-link" href={base + "/applications/" + row.id}>
                  {row.name}
                </Link>
                <p className="text-xs text-slate-500">
                  {row.branch} · {row.batch}
                </p>
              </td>
              <td>
                {row.opening}
                <p className="text-xs text-slate-500">{row.company}</p>
              </td>
              <td>
                <Eligibility value={row.eligibility} />
              </td>
              <td>
                <Badge
                  tone={
                    row.status === "Rejected" ? "red" : row.status === "Verified" ? "green" : "blue"
                  }
                >
                  {row.status}
                </Badge>
              </td>
              <td>{row.date}</td>
            </>
          )}
        />
      </section>
    </>
  );
}

function LiveReviewBar({ records, clear, onComplete }) {
  const { saving, setSaving, notify, fail } = useAdmin();
  const [selectedAction, setSelectedAction] = useState(null);
  const [remarks, setRemarks] = useState("");
  const [results, setResults] = useState([]);

  const actionMap = new Map();
  for (const record of records) {
    for (const item of record.allowedActions || []) {
      actionMap.set(item.action, item);
    }
  }
  const choices = Array.from(actionMap.values());

  async function apply() {
    if (!selectedAction) return;
    const applicationIds = records.map((row) => row.id);
    const actionKey = selectedAction.action;
    setSelectedAction(null);
    setSaving(true);
    try {
      const response = await bulkAdminApplicationAction({
        applicationIds,
        action: actionKey,
        remarks: remarks.trim() || undefined,
      });
      setRemarks("");
      setResults(response.results || []);
      notify(
        `${response.summary?.succeeded ?? 0} of ${response.summary?.requested ?? applicationIds.length} updated.`
      );
      clear?.();
      await onComplete?.();
    } catch (err) {
      fail(err?.message || "Unable to apply review action.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {records.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {clear && <strong className="mr-2 text-sm">{records.length} selected</strong>}
          {choices.length ? (
            choices.map((item) => (
              <Action
                disabled={saving}
                key={item.action}
                secondary
                onClick={() => setSelectedAction(item)}
              >
                {item.label}
              </Action>
            ))
          ) : (
            <p className="text-sm">No further actions available.</p>
          )}
        </div>
      )}
      {selectedAction && (
        <Dialog
          close={() => setSelectedAction(null)}
          title={`${selectedAction.label} — ${records.length} selected`}
        >
          <ul className="mb-4 max-h-40 space-y-2 overflow-auto text-sm">
            {records.map((record) => (
              <li key={record.id} className="flex flex-wrap justify-between gap-2">
                <span>{record.student?.fullName || "Applicant"}</span>
                <span className="text-slate-500">{record.status.replaceAll("_", " ")}</span>
              </li>
            ))}
          </ul>
          <Field
            label="Internal remarks (staff-only, optional)"
            multiline
            rows={2}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
          />
          <div className="mt-5 flex justify-end gap-3">
            <Action secondary onClick={() => setSelectedAction(null)}>
              Cancel
            </Action>
            <Action onClick={apply}>Confirm</Action>
          </div>
        </Dialog>
      )}
      {!!results.length && (
        <Dialog close={() => setResults([])} title="Review results">
          <ul className="space-y-3 text-sm">
            {results.map((item) => (
              <li key={item.applicationId}>
                {item.studentName || item.applicationId} ·{" "}
                <span className={item.success ? "text-emerald-700" : "text-rose-700"}>
                  {item.success ? `Updated to ${item.status}` : item.error}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-5">
            <Action onClick={() => setResults([])}>Done</Action>
          </div>
        </Dialog>
      )}
    </>
  );
}

function LiveApplicationDetail({ id }) {
  const [app, setApp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError("");
      try {
        const result = await fetchAdminApplication(id, signal);
        setApp(result);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setError(err?.message || "Could not load application.");
      } finally {
        setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (loading) return <LoadingRecords />;
  if (error) return <ErrorNotice retry={() => load()}>{error}</ErrorNotice>;
  if (!app) return <Missing section="applications" />;

  return (
    <ApplicationProfile key={app.id} app={app} onUpdated={setApp}>
      <LiveReviewBar records={[app]} onComplete={() => load()} />
    </ApplicationProfile>
  );
}

function LiveApplications({ params }) {
  const { base } = useAdmin();
  const [filters, setFilters] = useState({});
  const [filterLabels, setFilterLabels] = useState({ company: "", opening: "" });
  const [pageNumber, setPageNumber] = useState(1);
  const [pageData, setPageData] = useState(null);
  const [selection, setSelection] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const id = params?.id;

  const fetchCompanyFilterOptions = useCallback(
    ({ page, pageSize, search }, signal) =>
      fetchAdminCompaniesPage({ page, pageSize, filters: { search } }, signal),
    []
  );

  const fetchOpeningFilterOptions = useCallback(
    ({ page, pageSize, search }, signal) =>
      fetchAdminOpeningsPage({ page, pageSize, filters: { search } }, signal),
    []
  );

  useEffect(() => {
    if (id) return;
    const controller = new AbortController();
    fetchBranches(controller.signal)
      .then((list) => setBranches(list || []))
      .catch(() => {});
    return () => controller.abort();
  }, [id]);

  const load = useCallback(
    async (signal) => {
      if (id) return;
      setLoading(true);
      setError("");
      try {
        const result = await fetchAdminApplicationsPage(
          {
            page: pageNumber,
            pageSize: 8,
            filters,
          },
          signal
        );
        setPageData(result);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setError(err?.message || "Could not load applications.");
      } finally {
        setLoading(false);
      }
    },
    [id, pageNumber, filters]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (id) return <LiveApplicationDetail key={id} id={id} />;

  const items = pageData?.items || [];

  function setFilter(key, value) {
    setSelection([]);
    setPageNumber(1);
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  const checkbox = (
    <input
      type="checkbox"
      aria-label="Select all applications on this page"
      checked={!!items.length && selection.length === items.length}
      onChange={(event) => setSelection(event.target.checked ? items.map((row) => row.id) : [])}
    />
  );

  return (
    <>
      <div className="heading">
        <h1>Applications</h1>
        <Action
          secondary
          onClick={() => {
            setSelection([]);
            setPageNumber(1);
            setFilterLabels({ company: "", opening: "" });
            setFilters({});
          }}
        >
          Clear filters
        </Action>
      </div>
      {error && <ErrorNotice retry={() => load()}>{error}</ErrorNotice>}
      <section className="panel">
        <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-4">
          <Field
            label="Search"
            placeholder="Student, enrollment or opening"
            value={filters.search || ""}
            onChange={(e) => setFilter("search", e.target.value)}
          />
          <PaginatedSearchSelect
            label="Company"
            allLabel="All companies"
            value={filters.companyId || ""}
            selectedLabel={filterLabels.company}
            fetchPage={fetchCompanyFilterOptions}
            getOptionLabel={(c) => c.name}
            getOptionMeta={(c) => [c.industry, c.status].filter(Boolean).join(" · ")}
            placeholder="Search companies"
            onChange={(nextId, item) => {
              setFilterLabels((prev) => ({ ...prev, company: item?.name || "" }));
              setFilter("companyId", nextId);
            }}
          />
          <PaginatedSearchSelect
            label="Opening"
            allLabel="All openings"
            value={filters.openingId || ""}
            selectedLabel={filterLabels.opening}
            fetchPage={fetchOpeningFilterOptions}
            getOptionLabel={(o) => o.title}
            getOptionMeta={(o) => [o.company?.name, o.status].filter(Boolean).join(" · ")}
            placeholder="Search openings"
            onChange={(nextId, item) => {
              setFilterLabels((prev) => ({ ...prev, opening: item?.title || "" }));
              setFilter("openingId", nextId);
            }}
          />
          <Field
            label="Branch"
            options={[
              { value: "", label: "All" },
              ...branches.map((b) => ({ value: b.id, label: b.code })),
            ]}
            value={filters.branchId || ""}
            onChange={(e) => setFilter("branchId", e.target.value)}
          />
          <Field
            label="Batch year"
            type="number"
            placeholder="e.g. 2027"
            value={filters.batchYear || ""}
            onChange={(e) => setFilter("batchYear", e.target.value)}
          />
          <Field
            label="Status"
            options={[
              { value: "", label: "All" },
              ...APPLICATION_STATUS_VALUES.map((s) => ({
                value: s,
                label: s.replaceAll("_", " "),
              })),
            ]}
            value={filters.status || ""}
            onChange={(e) => setFilter("status", e.target.value)}
          />
          <Field
            label="Eligibility"
            options={[
              { value: "", label: "All" },
              ...ELIGIBILITY_STATUS_VALUES.map((s) => ({
                value: s,
                label: s.replaceAll("_", " "),
              })),
            ]}
            value={filters.eligibilityStatus || ""}
            onChange={(e) => setFilter("eligibilityStatus", e.target.value)}
          />
          <Field
            type="date"
            label="Submitted on (IST)"
            value={filters.submittedDate || ""}
            onChange={(e) => setFilter("submittedDate", e.target.value)}
          />
          <Field
            type="date"
            label="Submitted from (IST)"
            value={filters.submittedFrom || ""}
            onChange={(e) => setFilter("submittedFrom", e.target.value)}
          />
          <Field
            type="date"
            label="Submitted to (IST)"
            value={filters.submittedTo || ""}
            onChange={(e) => setFilter("submittedTo", e.target.value)}
          />
        </div>
        <div className={selection.length ? "px-5 pb-5" : ""}>
          <LiveReviewBar
            records={items.filter((row) => selection.includes(row.id))}
            clear={() => setSelection([])}
            onComplete={() => load()}
          />
        </div>
        {loading ? (
          <div className="p-5">
            <LoadingRecords />
          </div>
        ) : (
          pageData && (
            <DataTable
              headers={[checkbox, "Applicant", "Opening", "Eligibility", "Status", "Submitted"]}
              page={pageData}
              onPageChange={(next) => {
                setSelection([]);
                setPageNumber(next);
              }}
              renderRow={(row) => (
                <>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={"Select " + (row.student?.fullName || row.id)}
                      checked={selection.includes(row.id)}
                      onChange={(event) =>
                        setSelection(
                          event.target.checked
                            ? [...selection, row.id]
                            : selection.filter((item) => item !== row.id)
                        )
                      }
                    />
                  </td>
                  <td>
                    <Link className="text-link" href={base + "/applications/" + row.id}>
                      {row.student?.fullName || "Applicant"}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {row.student?.branch?.code || "—"} · {row.student?.batchYear || "—"}
                    </p>
                  </td>
                  <td>
                    {row.opening?.title || "—"}
                    <p className="text-xs text-slate-500">{row.opening?.company?.name || ""}</p>
                  </td>
                  <td>
                    <Eligibility value={row.eligibilityStatus} />
                  </td>
                  <td>
                    <Badge
                      tone={
                        row.status === "REJECTED" || row.status === "NOT_SELECTED"
                          ? "red"
                          : row.status === "VERIFIED" || row.status === "SELECTED" || row.status === "HIRED"
                            ? "green"
                            : "blue"
                      }
                    >
                      {row.status.replaceAll("_", " ")}
                    </Badge>
                  </td>
                  <td>{new Date(row.submittedAt).toLocaleDateString("en-IN")}</td>
                </>
              )}
            />
          )
        )}
      </section>
    </>
  );
}

export default function Applications({ params }) {
  const { preview } = useAdmin();
  return preview ? <PreviewApplications params={params} /> : <LiveApplications params={params} />;
}
