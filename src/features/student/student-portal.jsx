"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import ProfileRequired from "@/components/student/profile-required";
import { UserButton } from "@clerk/nextjs";
import {
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  Files,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import { requestJson, requestPage } from "@/lib/api-client";
import { Action, Badge, DataTable, Dialog, Field } from "@/components/shared/recruitment-ui";
import {
  EmptyState,
  ErrorNotice,
  LoadingRecords,
  Notification,
} from "@/components/shared/request-states";
import { ApplyOpeningDialog } from "@/components/student/apply-opening-dialog";
import {
  ApplicationStatusBadge,
  EligibilityBadge,
} from "@/components/student/eligibility-badge";
import { WithdrawApplicationDialog } from "@/components/student/withdraw-application-dialog";
import {
  canJoinInterview,
  formatIstDate,
  formatIstTimeRange,
  getInterviewStatusTone,
} from "@/features/student/recruitment-utils";

function OpportunitiesTab({ notify }) {
  const [search, setSearch] = useState("");
  const [employmentType, setEmploymentType] = useState("");
  const [workMode, setWorkMode] = useState("");
  const [eligibilityFilter, setEligibilityFilter] = useState("");
  const [pageNumber, setPageNumber] = useState(1);
  const [pageData, setPageData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [lastApplied, setLastApplied] = useState(null);

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError("");
      try {
        const result = await requestPage(
          "v1/student/openings",
          {
            page: pageNumber,
            pageSize: 8,
            filters: {
              search: search.trim(),
              employmentType,
              workMode,
              eligibilityStatus: eligibilityFilter,
            },
          },
          signal
        );
        if (!signal?.aborted) setPageData(result);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setError(err?.message || "Could not load openings.");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [pageNumber, search, employmentType, workMode, eligibilityFilter]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function handleApplied(application) {
    const openingTitle = selected?.title || "this opening";
    setSelected(null);
    setLastApplied(
      application?.id
        ? { id: application.id, title: openingTitle }
        : null
    );
    notify(`Applied to ${openingTitle}.`);
    await load();
  }

  if (!loading && !error && pageData?.profileRequired) return <ProfileRequired />;

  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <div className="grid gap-4 border-b border-slate-100 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <Field
          label="Search opportunities"
          placeholder="Role, company or location"
          value={search}
          onChange={(e) => {
            setPageNumber(1);
            setSearch(e.target.value);
          }}
        />
        <Field
          label="Employment type"
          options={[
            { value: "", label: "All types" },
            { value: "INTERN", label: "Internship" },
            { value: "FULL_TIME", label: "Full-time" },
            { value: "PART_TIME", label: "Part-time" },
            { value: "CONTRACT", label: "Contract" },
          ]}
          value={employmentType}
          onChange={(e) => {
            setPageNumber(1);
            setEmploymentType(e.target.value);
          }}
        />
        <Field
          label="Work mode"
          options={[
            { value: "", label: "All modes" },
            { value: "ONSITE", label: "On-site" },
            { value: "HYBRID", label: "Hybrid" },
            { value: "REMOTE", label: "Remote" },
          ]}
          value={workMode}
          onChange={(e) => {
            setPageNumber(1);
            setWorkMode(e.target.value);
          }}
        />
        <Field
          label="Eligibility"
          options={[
            { value: "", label: "All statuses" },
            { value: "ELIGIBLE", label: "Eligible" },
            { value: "NEEDS_REVIEW", label: "Needs review" },
            { value: "INELIGIBLE", label: "Ineligible" },
          ]}
          value={eligibilityFilter}
          onChange={(e) => {
            setPageNumber(1);
            setEligibilityFilter(e.target.value);
          }}
        />
      </div>

      {lastApplied && (
        <div
          role="status"
          className="mx-5 mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 size={18} className="shrink-0 text-emerald-600" />
            Application submitted for {lastApplied.title}.
          </span>
          <div className="flex items-center gap-4">
            <Link
              href={`/student/applications/${lastApplied.id}`}
              className="inline-flex items-center gap-1 font-semibold text-emerald-800 underline hover:text-emerald-950"
            >
              View application
              <ArrowUpRight size={15} />
            </Link>
            <button
              type="button"
              onClick={() => setLastApplied(null)}
              className="text-xs font-medium text-emerald-700 hover:underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="p-5">
          <ErrorNotice retry={() => load()}>{error}</ErrorNotice>
        </div>
      )}

      {loading ? (
        <div className="p-5">
          <LoadingRecords />
        </div>
      ) : (
        pageData && (
          <DataTable
            headers={["Role", "Company", "Mode", "Deadline", "Eligibility", "Action"]}
            page={pageData}
            onPageChange={setPageNumber}
            empty="No published openings match your filters right now."
            renderRow={(row) => (
              <>
                <td>
                  <Link
                    href={`/student/openings/${row.id}`}
                    className="font-semibold text-slate-900 hover:text-indigo-700 hover:underline"
                  >
                    {row.title}
                  </Link>
                  <p className="text-xs text-slate-500">
                    {row.employmentType.replaceAll("_", " ")}
                    {row.compensation ? ` · ${row.compensation}` : ""}
                  </p>
                </td>
                <td>
                  {row.company?.name || "—"}
                  <p className="text-xs text-slate-500">{row.location || row.company?.location || ""}</p>
                </td>
                <td>{row.workMode}</td>
                <td>
                  {formatIstDate(row.deadline)}{" "}
                  <span className="text-xs text-slate-400">IST</span>
                </td>
                <td>
                  <EligibilityBadge status={row.eligibility?.status} />
                </td>
                <td>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/student/openings/${row.id}`}
                      className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      View Details
                    </Link>
                    {row.application ? (
                      <Link
                        href={`/student/applications/${row.application.id}`}
                        className="inline-flex items-center hover:opacity-85"
                        title="Open application details"
                      >
                        <ApplicationStatusBadge status={row.application.status} />
                      </Link>
                    ) : row.eligibility?.status !== "INELIGIBLE" && row.eligibility?.snapshot?.student?.academicRecordId === null ? (
                      <Link href="/student/academics" className="font-semibold text-indigo-700 hover:underline">
                        Add academic records
                      </Link>
                    ) : row.eligibility?.status === "INELIGIBLE" ? (
                      <span className="max-w-44 truncate text-xs text-rose-700" title={row.eligibility?.reasons?.[0] || "Not eligible"}>
                        {row.eligibility?.reasons?.[0] || "Not eligible"}
                      </span>
                    ) : (
                      <Action secondary onClick={() => setSelected(row)}>
                        Apply
                      </Action>
                    )}
                  </div>
                </td>
              </>
            )}
          />
        )
      )}

      {selected && (
        <ApplyOpeningDialog
          opening={selected}
          onClose={() => setSelected(null)}
          onApplied={handleApplied}
        />
      )}
    </section>
  );
}

function ApplicationsTab({ notify, fail }) {
  const [pageNumber, setPageNumber] = useState(1);
  const [pageData, setPageData] = useState(null);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirmWithdrawOpen, setConfirmWithdrawOpen] = useState(false);

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError("");
      try {
        const result = await requestPage(
          "v1/student/applications",
          { page: pageNumber, pageSize: 8, filters: {} },
          signal
        );
        if (!signal?.aborted) setPageData(result);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setError(err?.message || "Could not load applications.");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [pageNumber]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function inspectApplication(id) {
    try {
      const res = await requestJson(`v1/student/applications/${id}`);
      setSelected(res.data?.application || null);
    } catch (err) {
      fail(err?.message || "Could not load application details.");
    }
  }

  async function handleWithdrawn(updated) {
    setSelected(updated);
    setConfirmWithdrawOpen(false);
    notify("Application withdrawn.");
    await load();
  }

  if (loading) return <LoadingRecords />;
  if (error) return <ErrorNotice retry={() => load()}>{error}</ErrorNotice>;

  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      {pageData && (
        <DataTable
          headers={["Opening", "Company", "Eligibility", "Status", "Submitted", "Actions"]}
          page={pageData}
          onPageChange={setPageNumber}
          empty="You have not submitted any recruitment applications yet."
          renderRow={(row) => (
            <>
              <td className="font-medium text-slate-900">
                <Link
                  href={`/student/applications/${row.id}`}
                  className="hover:text-indigo-700 hover:underline"
                >
                  {row.opening?.title || "—"}
                </Link>
              </td>
              <td>{row.opening?.company?.name || "—"}</td>
              <td>
                <EligibilityBadge status={row.eligibilityStatus} />
              </td>
              <td>
                <ApplicationStatusBadge status={row.status} />
              </td>
              <td>{formatIstDate(row.submittedAt)}</td>
              <td>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/student/applications/${row.id}`}
                    className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    View Details
                  </Link>
                  <Action secondary onClick={() => inspectApplication(row.id)}>
                    Quick view
                  </Action>
                </div>
              </td>
            </>
          )}
        />
      )}

      {selected && (
        <Dialog
          title={`${selected.opening?.title || "Application"} · ${selected.opening?.company?.name || ""}`}
          close={() => setSelected(null)}
        >
          <div className="space-y-4 text-sm text-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <ApplicationStatusBadge status={selected.status} />
              <EligibilityBadge status={selected.eligibilityStatus} />
            </div>
            {selected.resume?.downloadUrl && (
              <a
                href={selected.resume.downloadUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-indigo-700 hover:underline"
              >
                <ExternalLink size={15} />
                Submitted resume: {selected.resume.title}
              </a>
            )}
            <div>
              <h3 className="mb-2 font-semibold text-slate-900">Timeline</h3>
              <ol className="space-y-2 border-l border-indigo-200 pl-3">
                {(selected.statusHistory || []).map((entry) => (
                  <li key={entry.id} className="flex justify-between gap-3 text-xs">
                    <span>{entry.newStatus.replaceAll("_", " ")}</span>
                    <span className="text-slate-500">
                      {formatIstDate(entry.createdAt)}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <Link
                href={`/student/applications/${selected.id}`}
                className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-700 hover:underline"
              >
                Open full details
                <ArrowUpRight size={15} />
              </Link>
              {selected.canWithdraw && (
                <Action
                  secondary
                  onClick={() => setConfirmWithdrawOpen(true)}
                >
                  Withdraw application
                </Action>
              )}
            </div>
          </div>
        </Dialog>
      )}

      {selected && confirmWithdrawOpen && (
        <WithdrawApplicationDialog
          application={selected}
          onClose={() => setConfirmWithdrawOpen(false)}
          onWithdrawn={handleWithdrawn}
        />
      )}
    </section>
  );
}

function InterviewsTab() {
  const [pageNumber, setPageNumber] = useState(1);
  const [pageData, setPageData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(
    async (signal, { isRefresh = false } = {}) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError("");
      try {
        const result = await requestPage(
          "v1/student/interviews",
          { page: pageNumber, pageSize: 8, filters: {} },
          signal
        );
        if (!signal?.aborted) setPageData(result);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setPageData(null);
        setError(err?.message || "Could not load interviews.");
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [pageNumber]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (loading) return <LoadingRecords />;
  if (error) return <ErrorNotice retry={() => load()}>{error}</ErrorNotice>;

  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <p className="text-xs font-medium text-slate-500">
          All interview times are displayed in IST (Asia/Kolkata).
        </p>
        <Action
          secondary
          disabled={refreshing}
          onClick={() => load(undefined, { isRefresh: true })}
        >
          <span className="inline-flex items-center gap-1.5">
            <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
            {refreshing ? "Refreshing..." : "Refresh"}
          </span>
        </Action>
      </div>

      {pageData && (
        <DataTable
          headers={["Opening", "Round & Instructions", "Time (IST)", "Mode", "Venue / Link", "Status"]}
          page={pageData}
          onPageChange={setPageNumber}
          empty="No interviews scheduled yet."
          renderRow={(row) => {
            const opening = row.application?.opening;
            const openingId = opening?.id;
            const applicationId = row.applicationId || row.application?.id;
            const joinable = canJoinInterview(row);
            const isCancelled = row.status === "CANCELLED";

            return (
              <>
                <td>
                  {openingId ? (
                    <Link
                      href={`/student/openings/${openingId}`}
                      className="font-semibold text-slate-900 hover:text-indigo-700 hover:underline"
                    >
                      {opening?.title || "—"}
                    </Link>
                  ) : (
                    <strong className="text-slate-900">{opening?.title || "—"}</strong>
                  )}
                  <p className="text-xs text-slate-500">
                    {opening?.company?.name || ""}
                  </p>
                  {applicationId && (
                    <Link
                      href={`/student/applications/${applicationId}`}
                      className="mt-1 inline-flex items-center gap-0.5 text-xs font-medium text-indigo-600 hover:underline"
                    >
                      View application
                      <ArrowUpRight size={12} />
                    </Link>
                  )}
                </td>
                <td className="max-w-xs">
                  <p className="font-medium text-slate-900">
                    Round {row.roundNumber} · {row.title}
                  </p>
                  {row.instructions && (
                    <p className="mt-1 whitespace-pre-line text-xs text-slate-500">
                      {row.instructions}
                    </p>
                  )}
                </td>
                <td className="whitespace-nowrap text-xs text-slate-700">
                  {formatIstTimeRange(row.scheduledAt, row.endAt)}
                </td>
                <td>{row.mode}</td>
                <td>
                  {isCancelled ? (
                    <span className="text-xs text-slate-400">Cancelled</span>
                  ) : row.mode === "ONLINE" ? (
                    joinable ? (
                      <a
                        href={row.meetingLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-indigo-700 hover:underline"
                      >
                        Join meeting
                        <ExternalLink size={13} />
                      </a>
                    ) : (
                      <span className="text-xs text-slate-500">
                        {row.status === "COMPLETED" ? "Completed" : "Link pending"}
                      </span>
                    )
                  ) : (
                    <span className="text-xs text-slate-700">{row.venue || "—"}</span>
                  )}
                </td>
                <td>
                  <Badge tone={getInterviewStatusTone(row.status)}>
                    {row.status}
                  </Badge>
                </td>
              </>
            );
          }}
        />
      )}
    </section>
  );
}

function useFeedback() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const dismiss = useCallback(() => {
    setMessage("");
    setError("");
  }, []);

  const notify = useCallback((text) => {
    setError("");
    setMessage(text);
  }, []);

  const fail = useCallback((text) => {
    setMessage("");
    setError(text);
  }, []);

  return { message, error, dismiss, notify, fail };
}

function SectionContent({ section, notify, fail }) {
  if (section === "openings") return <OpportunitiesTab notify={notify} fail={fail} />;
  if (section === "applications") return <ApplicationsTab notify={notify} fail={fail} />;
  if (section === "interviews") return <InterviewsTab />;
  return <EmptyState title="Select a section" />;
}

/**
 * Renders a single recruitment section inside the StudentShell route layout.
 */
export function StudentRecruitmentSection({ section }) {
  const { message, error, dismiss, notify, fail } = useFeedback();

  return (
    <div className="space-y-4">
      {error && <ErrorNotice dismiss={dismiss}>{error}</ErrorNotice>}
      {message && (
        <Notification key={message} dismiss={dismiss}>
          {message}
        </Notification>
      )}
      <SectionContent section={section} notify={notify} fail={fail} />
    </div>
  );
}

export default function StudentPortal({ account }) {
  const [tab, setTab] = useState("openings");
  const { message, error, dismiss, notify, fail } = useFeedback();

  const tabs = [
    ["openings", "Opportunities", BriefcaseBusiness],
    ["applications", "My Applications", Files],
    ["interviews", "Interviews", CalendarDays],
  ];

  return (
    <div className="min-h-screen bg-[#f6f7fb] text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-8">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">EDC Recruitment Portal</h1>
            <p className="text-xs text-slate-500">
              Welcome, {account.name} · {account.email}
            </p>
          </div>
          <UserButton afterSignOutUrl="/sign-in" />
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8">
        <nav aria-label="Student recruitment sections" className="flex flex-wrap gap-2">
          {tabs.map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                dismiss();
                setTab(key);
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition ${
                tab === key
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Icon size={17} />
              {label}
            </button>
          ))}
        </nav>

        {error && <ErrorNotice dismiss={dismiss}>{error}</ErrorNotice>}
        {message && (
          <Notification key={message} dismiss={dismiss}>
            {message}
          </Notification>
        )}

        <SectionContent section={tab} notify={notify} fail={fail} />
      </main>
    </div>
  );
}
