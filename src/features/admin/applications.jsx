"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Action, Badge, DataTable, Field } from "@/components/shared/recruitment-ui";
import { ErrorNotice, LoadingRecords } from "@/components/shared/request-states";
import { useAdmin } from "./workspace";
import { Missing } from "./records";
import { PaginatedSearchSelect } from "./paginated-select";
import { ApplicationProfile, Eligibility } from "./application-profile";
import { OpeningRankPanel } from "./opening-rank-panel";
import {
  fetchAdminApplication,
  fetchAdminApplicationsPage,
  fetchAdminCompaniesPage,
  fetchAdminOpeningsPage,
  fetchBranches,
} from "./admin-api-service";
import {
  APPLICATION_STATUS_VALUES,
  ELIGIBILITY_STATUS_VALUES,
} from "@/modules/applications/applications.constants";

import { localPage } from "@/lib/pagination";
import { ReviewBar } from "./review-bar";
import { useAdminRequest } from "./use-admin-request";
import { applicationColumns } from "./table-columns";
import { useTablePage } from "./use-table-page";
import { formatIST } from "./dates";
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
  const [rankOpeningId, setRankOpeningId] = useState("");
  const { pageNumber, setPageNumber, sort, changeSort } = useTablePage();
  const rows = data.applications;
  useEffect(() => {
    const openingParam = new URLSearchParams(window.location.search).get("openingId");
    if (!openingParam) return;
    const match = (data?.openings ?? []).find((o) => o.id === openingParam);
    if (match) {
      setRankOpeningId(match.id);
      setValues((prev) => ({ ...prev, opening: match.title }));
    }
  }, [data]);
  if (params?.id) {
    const app = rows.find((item) => item.id === params.id);
    return app ? (
      <ApplicationProfile key={app.id} app={app}>
        <ReviewBar records={[app]} />
      </ApplicationProfile>
    ) : (
      <Missing section="applications" />
    );
  }

  const { search, submittedDate, submittedFrom, submittedTo, ...exact } = values;
  const invalid = submittedFrom && submittedTo && submittedFrom > submittedTo;
  const visible = rows.filter(
    (row) =>
      Object.entries(exact).every(([key, value]) => !value || row[key] === value) &&
      (!search ||
        [row.name, row.enrollment, row.opening].some((value) =>
          value?.toLowerCase().includes(search.trim().toLowerCase()),
        )) &&
      (!submittedDate || row.date === submittedDate) &&
      (!submittedFrom || row.date >= submittedFrom) &&
      (!submittedTo || row.date <= submittedTo),
  );
  const page = localPage(visible, { page: pageNumber, pageSize: 8, sort }, applicationColumns);
  function filter(key, value) {
    setSelection([]);
    setPageNumber(1);
    setValues(updateFilter(values, key, value));
    if (key === "opening") {
      const match = (data?.openings ?? []).find((o) => o.title === value);
      setRankOpeningId(match?.id ?? "");
    }
  }
  const checkbox = (
    <input
      type="checkbox"
      aria-label="Select all applications on this page"
      checked={!!page.items.length && selection.length === page.items.length}
      onChange={(event) => setSelection(event.target.checked ? page.items.map((row) => row.id) : [])}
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
            setRankOpeningId("");
            setPageNumber(1);
          }}
        >
          Clear filters
        </Action>
      </div>
      <OpeningRankPanel
        openingId={rankOpeningId}
        openingTitle={values.opening || ""}
        onOpeningChange={(nextId, nextTitle) => {
          setRankOpeningId(nextId);
          filter("opening", nextTitle || "");
        }}
      />
      <section className="panel">
        <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-4">
          <Field
            label="Search"
            maxLength={120}
            placeholder="Student, enrollment or opening"
            value={search ?? ""}
            onChange={(e) => filter("search", e.target.value)}
          />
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
            label="Submitted on (IST)"
            value={values.submittedDate || ""}
            onChange={(e) => filter("submittedDate", e.target.value)}
          />
          <Field
            type="date"
            label="Submitted from (IST)"
            value={values.submittedFrom || ""}
            onChange={(e) => filter("submittedFrom", e.target.value)}
          />
          <Field
            type="date"
            label="Submitted to (IST)"
            value={values.submittedTo || ""}
            onChange={(e) => filter("submittedTo", e.target.value)}
          />
        </div>
        {invalid && <ErrorNotice>End date must be on or after the start date.</ErrorNotice>}
        <ReviewBar
          key={JSON.stringify([values, pageNumber, sort])}
          records={page.items.filter((row) => selection.includes(row.id))}
          clear={() => setSelection([])}
        />
        {!invalid && (
          <DataTable
            page={page}
            onPageChange={(next) => {
              setSelection([]);
              setPageNumber(next);
            }}
            headers={[checkbox, ...applicationColumns]}
            sort={sort}
            onSortChange={(next) => {
              setSelection([]);
              changeSort(next);
            }}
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
                          : selection.filter((id) => id !== row.id),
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
        )}
      </section>
    </>
  );
}

function updateFilter(filters, key, value) {
  const next = { ...filters, [key]: value };
  if (key === "submittedDate" && value) {
    delete next.submittedFrom;
    delete next.submittedTo;
  } else if (value && ["submittedFrom", "submittedTo"].includes(key)) delete next.submittedDate;
  return next;
}

function LiveApplicationDetail({ id }) {
  const load = useCallback((signal) => fetchAdminApplication(id, signal), [id]);
  const { data: app, loading, error, retry } = useAdminRequest(load);
  if (error) return <ErrorNotice retry={retry}>{error.message}</ErrorNotice>;
  if (!loading && !app) return <Missing section="applications" />;
  return (
    <>
      {loading ? <LoadingRecords /> : <ApplicationProfile app={app} onUpdated={retry} />}
      <section className="panel space-y-4 p-5 sm:p-6">
        <h2>Review actions</h2>
        <ReviewBar records={app ? [app] : []} onComplete={retry} />
      </section>
    </>
  );
}
function LiveApplications({ params }) {
  const { base } = useAdmin();
  const [filters, setFilters] = useState({});
  const [filterLabels, setFilterLabels] = useState({ company: "", opening: "" });
  const { pageNumber, setPageNumber, sort, changeSort } = useTablePage();
  const [selection, setSelection] = useState([]);
  const id = params?.id;

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const openingId = sp.get("openingId");
    const openingTitle = sp.get("openingTitle") || "";
    if (openingId) {
      setFilters((prev) => ({ ...prev, openingId }));
      if (openingTitle) setFilterLabels((prev) => ({ ...prev, opening: openingTitle }));
    }
  }, []);

  const fetchCompanyFilterOptions = useCallback(
    ({ page, pageSize, search }, signal) =>
      fetchAdminCompaniesPage({ page, pageSize, filters: { search } }, signal),
    [],
  );

  const fetchOpeningFilterOptions = useCallback(
    ({ page, pageSize, search }, signal) =>
      fetchAdminOpeningsPage({ page, pageSize, filters: { search } }, signal),
    [],
  );

  const branchRequest = useAdminRequest(id ? null : fetchBranches);
  const branches = branchRequest.data ?? [];
  const invalid =
    filters.submittedFrom && filters.submittedTo && filters.submittedFrom > filters.submittedTo;
  const load = useCallback(
    (signal) => fetchAdminApplicationsPage({ page: pageNumber, pageSize: 8, filters, sort }, signal),
    [pageNumber, filters, sort],
  );
  const { data: pageData, loading, error, retry } = useAdminRequest(id || invalid ? null : load);
  if (id) return <LiveApplicationDetail key={id} id={id} />;

  const items = pageData?.items || [];

  function setFilter(key, value) {
    setSelection([]);
    setPageNumber(1);
    setFilters((prev) => updateFilter(prev, key, value));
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
      {branchRequest.error && (
        <ErrorNotice retry={branchRequest.retry}>Branch filters could not be loaded.</ErrorNotice>
      )}
      {invalid && <ErrorNotice>End date must be on or after the start date.</ErrorNotice>}
      {error && <ErrorNotice retry={retry}>{error.message}</ErrorNotice>}
      <OpeningRankPanel
        openingId={filters.openingId || ""}
        openingTitle={filterLabels.opening || ""}
        onOpeningChange={(nextId, nextTitle) => {
          setFilterLabels((prev) => ({ ...prev, opening: nextTitle || "" }));
          setFilter("openingId", nextId);
        }}
        onReviewComplete={retry}
      />
      <section className="panel">
        <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-4">
          <Field
            label="Search"
            maxLength={120}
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
        <ReviewBar
          key={JSON.stringify([filters, pageNumber, sort])}
          records={items.filter((row) => selection.includes(row.id))}
          clear={() => setSelection([])}
          onComplete={retry}
        />
        {loading ? (
          <div className="p-5">
            <LoadingRecords />
          </div>
        ) : (
          pageData && (
            <DataTable
              headers={[checkbox, ...applicationColumns]}
              sort={sort}
              onSortChange={(next) => {
                setSelection([]);
                changeSort(next);
              }}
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
                            : selection.filter((item) => item !== row.id),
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
                          : row.status === "VERIFIED" ||
                              row.status === "SELECTED" ||
                              row.status === "HIRED"
                            ? "green"
                            : "blue"
                      }
                    >
                      {row.status.replaceAll("_", " ")}
                    </Badge>
                  </td>
                  <td>{formatIST(row.submittedAt)}</td>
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
