"use client";

import { useCallback, useEffect, useState } from "react";
import { UserButton } from "@clerk/nextjs";
import { BriefcaseBusiness, CalendarDays, Files, ExternalLink } from "lucide-react";
import { requestJson, requestPage, sendJson } from "@/lib/api-client";
import { Action, Badge, DataTable, Dialog, Field } from "@/components/shared/recruitment-ui";
import {
  EmptyState,
  ErrorNotice,
  LoadingRecords,
  Notification,
} from "@/components/shared/request-states";

function EligibilityBadge({ status }) {
  const tone =
    status === "ELIGIBLE" ? "green" : status === "NEEDS_REVIEW" ? "amber" : "red";
  return <Badge tone={tone}>{String(status || "NOT_EVALUATED").replaceAll("_", " ")}</Badge>;
}

function OpportunitiesTab({ notify, fail }) {
  const [search, setSearch] = useState("");
  const [employmentType, setEmploymentType] = useState("");
  const [workMode, setWorkMode] = useState("");
  const [eligibilityFilter, setEligibilityFilter] = useState("");
  const [pageNumber, setPageNumber] = useState(1);
  const [pageData, setPageData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [resumes, setResumes] = useState([]);
  const [resumeId, setResumeId] = useState("");
  const [submitting, setSubmitting] = useState(false);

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
        setPageData(result);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setError(err?.message || "Could not load openings.");
      } finally {
        setLoading(false);
      }
    },
    [pageNumber, search, employmentType, workMode, eligibilityFilter]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function openApplyModal(opening) {
    setSelected(opening);
    try {
      const res = await requestJson("v1/student/resumes");
      const list = res.data?.resumes || [];
      setResumes(list);
      const defaultResume = list.find((item) => item.isDefault) || list[0];
      setResumeId(defaultResume?.id || "");
    } catch (err) {
      fail(err?.message || "Could not load your resumes.");
    }
  }

  async function submitApplication(event) {
    event.preventDefault();
    if (!selected || !resumeId) return;
    setSubmitting(true);
    try {
      await sendJson(`v1/student/openings/${selected.id}/apply`, "POST", { resumeId });
      notify(`Applied to ${selected.title}.`);
      setSelected(null);
      await load();
    } catch (err) {
      fail(err?.message || "Unable to submit application.");
    } finally {
      setSubmitting(false);
    }
  }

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
                  <strong className="text-slate-900">{row.title}</strong>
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
                  {new Date(row.deadline).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}{" "}
                  <span className="text-xs text-slate-400">IST</span>
                </td>
                <td>
                  <EligibilityBadge status={row.eligibility?.status} />
                </td>
                <td>
                  {row.application ? (
                    <Badge tone="blue">{row.application.status.replaceAll("_", " ")}</Badge>
                  ) : row.eligibility?.status === "INELIGIBLE" ? (
                    <span className="text-xs text-rose-700">
                      {row.eligibility?.reasons?.[0] || "Not eligible"}
                    </span>
                  ) : (
                    <Action secondary onClick={() => openApplyModal(row)}>
                      View & Apply
                    </Action>
                  )}
                </td>
              </>
            )}
          />
        )
      )}

      {selected && (
        <Dialog title={selected.title} close={() => setSelected(null)}>
          <div className="space-y-4 text-sm text-slate-700">
            <p className="font-medium text-slate-900">
              {selected.company?.name} · {selected.workMode} ·{" "}
              {selected.location || selected.company?.location || "Location flexible"}
            </p>
            <p className="whitespace-pre-wrap">{selected.description}</p>
            {selected.responsibilities && (
              <div>
                <h3 className="font-semibold text-slate-900">Responsibilities</h3>
                <p className="whitespace-pre-wrap">{selected.responsibilities}</p>
              </div>
            )}
            {selected.eligibility?.reasons?.length > 0 && (
              <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                <strong>Eligibility notes:</strong> {selected.eligibility.reasons.join("; ")}
              </div>
            )}
            <form onSubmit={submitApplication} className="space-y-4 border-t border-slate-100 pt-4">
              {resumes.length === 0 ? (
                <p className="text-rose-700">
                  Upload a PDF resume in your profile before submitting an application.
                </p>
              ) : (
                <Field
                  label="Select resume version"
                  options={resumes.map((r) => ({
                    value: r.id,
                    label: r.isDefault ? `${r.title} (Default)` : r.title,
                  }))}
                  value={resumeId}
                  onChange={(e) => setResumeId(e.target.value)}
                  required
                />
              )}
              <div className="flex justify-end gap-3">
                <Action secondary onClick={() => setSelected(null)}>
                  Cancel
                </Action>
                <Action type="submit" disabled={submitting || resumes.length === 0}>
                  {submitting ? "Submitting…" : "Submit application"}
                </Action>
              </div>
            </form>
          </div>
        </Dialog>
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
  const [withdrawRemarks, setWithdrawRemarks] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);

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
        setPageData(result);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setError(err?.message || "Could not load applications.");
      } finally {
        setLoading(false);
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

  async function withdraw(id) {
    setWithdrawing(true);
    try {
      const body = withdrawRemarks.trim() ? { remarks: withdrawRemarks.trim() } : {};
      const res = await sendJson(`v1/student/applications/${id}/withdraw`, "POST", body);
      setSelected(res.data?.application || null);
      setConfirmWithdrawOpen(false);
      setWithdrawRemarks("");
      notify("Application withdrawn.");
      await load();
    } catch (err) {
      fail(err?.message || "Unable to withdraw application.");
    } finally {
      setWithdrawing(false);
    }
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
              <td className="font-medium text-slate-900">{row.opening?.title || "—"}</td>
              <td>{row.opening?.company?.name || "—"}</td>
              <td>
                <EligibilityBadge status={row.eligibilityStatus} />
              </td>
              <td>
                <Badge tone={row.status === "REJECTED" || row.status === "WITHDRAWN" ? "gray" : "blue"}>
                  {row.status.replaceAll("_", " ")}
                </Badge>
              </td>
              <td>{new Date(row.submittedAt).toLocaleDateString("en-IN")}</td>
              <td>
                <Action secondary onClick={() => inspectApplication(row.id)}>
                  Details
                </Action>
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
              <Badge>{selected.status.replaceAll("_", " ")}</Badge>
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
                      {new Date(entry.createdAt).toLocaleDateString("en-IN")}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
            {selected.canWithdraw && (
              <div className="flex justify-end border-t border-slate-100 pt-4">
                <Action
                  secondary
                  disabled={withdrawing}
                  onClick={() => setConfirmWithdrawOpen(true)}
                >
                  Withdraw application
                </Action>
              </div>
            )}
          </div>
        </Dialog>
      )}

      {selected && confirmWithdrawOpen && (
        <Dialog
          title="Confirm application withdrawal"
          close={() => {
            if (!withdrawing) {
              setConfirmWithdrawOpen(false);
              setWithdrawRemarks("");
            }
          }}
        >
          <div className="space-y-4 text-sm text-slate-700">
            <p>
              Are you sure you want to withdraw your application for{" "}
              <strong>{selected.opening?.title || "this opening"}</strong>? Active scheduled
              interviews will be cancelled and this action cannot be undone.
            </p>
            <Field
              label="Withdrawal remarks (optional, max 2000 characters)"
              multiline
              rows={3}
              maxLength={2000}
              value={withdrawRemarks}
              onChange={(e) => setWithdrawRemarks(e.target.value)}
            />
            <div className="flex justify-end gap-3">
              <Action
                secondary
                disabled={withdrawing}
                onClick={() => {
                  setConfirmWithdrawOpen(false);
                  setWithdrawRemarks("");
                }}
              >
                Cancel
              </Action>
              <Action disabled={withdrawing} onClick={() => withdraw(selected.id)}>
                {withdrawing ? "Withdrawing…" : "Confirm withdraw"}
              </Action>
            </div>
          </div>
        </Dialog>
      )}
    </section>
  );
}

function InterviewsTab() {
  const [pageNumber, setPageNumber] = useState(1);
  const [pageData, setPageData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError("");
      try {
        const result = await requestPage(
          "v1/student/interviews",
          { page: pageNumber, pageSize: 8, filters: {} },
          signal
        );
        setPageData(result);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setError(err?.message || "Could not load interviews.");
      } finally {
        setLoading(false);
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
      {pageData && (
        <DataTable
          headers={["Opening", "Round", "Time", "Mode", "Venue / Link", "Status"]}
          page={pageData}
          onPageChange={setPageNumber}
          empty="No interviews scheduled yet."
          renderRow={(row) => (
            <>
              <td>
                <strong className="text-slate-900">{row.application?.opening?.title || "—"}</strong>
                <p className="text-xs text-slate-500">
                  {row.application?.opening?.company?.name || ""}
                </p>
              </td>
              <td>
                Round {row.roundNumber} · {row.title}
              </td>
              <td>{new Date(row.scheduledAt).toLocaleString("en-IN")}</td>
              <td>{row.mode}</td>
              <td>
                {row.mode === "ONLINE" && row.meetingLink ? (
                  <a
                    href={row.meetingLink}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-indigo-700 hover:underline"
                  >
                    Join meeting
                  </a>
                ) : (
                  row.venue || "—"
                )}
              </td>
              <td>
                <Badge
                  tone={
                    row.status === "COMPLETED"
                      ? "green"
                      : row.status === "CANCELLED"
                        ? "gray"
                        : "blue"
                  }
                >
                  {row.status}
                </Badge>
              </td>
            </>
          )}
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
