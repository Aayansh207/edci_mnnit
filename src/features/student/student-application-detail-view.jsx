"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import ProfileRequired from "@/components/student/profile-required";
import {
  ArrowUpRight,
  Building2,
  CalendarClock,
  ExternalLink,
  FileText,
  IndianRupee,
  MapPin,
} from "lucide-react";
import { requestJson } from "@/lib/api-client";
import { Action, Badge } from "@/components/shared/recruitment-ui";
import {
  ErrorNotice,
  LoadingRecords,
  Notification,
} from "@/components/shared/request-states";
import {
  ApplicationStatusBadge,
  EligibilityBadge,
} from "@/components/student/eligibility-badge";
import { WithdrawApplicationDialog } from "@/components/student/withdraw-application-dialog";
import { formatFileSize } from "@/features/student/resumes-utils";
import {
  formatEnumLabel,
  formatIstDateTime,
  formatIstTimeRange,
  getInterviewStatusTone,
} from "@/features/student/recruitment-utils";

export default function StudentApplicationDetailView({ applicationId }) {
  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await requestJson(`v1/student/applications/${applicationId}`, {
          signal,
        });
        setApplication(res.data?.application || null);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setError(err);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [applicationId]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function handleWithdrawn() {
    setWithdrawOpen(false);
    setNotice("Application withdrawn.");
    await load();
  }

  if (loading) return <LoadingRecords />;
  if (error?.details?.profileRequired) return <ProfileRequired action="applying for openings" />;
  if (error) return <ErrorNotice retry={() => load()}>{error.message}</ErrorNotice>;
  if (!application) {
    return (
      <ErrorNotice retry={() => load()}>Application not found.</ErrorNotice>
    );
  }

  const opening = application.opening;
  const resumeSnapshot = application.eligibilitySnapshot?.resumeSnapshot || null;
  const submittedResume = application.resume || null;
  const resumeTitle = submittedResume?.title || resumeSnapshot?.title || null;
  const resumeFilename =
    submittedResume?.originalName || resumeSnapshot?.originalName || null;
  const resumeSize =
    submittedResume?.sizeBytes ?? resumeSnapshot?.sizeBytes ?? null;
  const eligibilityReasons = application.eligibilityReasons || [];
  const statusHistory = application.statusHistory || [];
  const interviews = application.interviews || [];

  return (
    <div className="space-y-6">
      {notice && <Notification dismiss={() => setNotice("")}>{notice}</Notification>}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <ApplicationStatusBadge status={application.status} />
              <EligibilityBadge status={application.eligibilityStatus} />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {opening?.title || "Application"}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                <Building2 size={15} className="text-slate-400" />
                {opening?.company?.name || "—"}
              </span>
              {(opening?.location || opening?.company?.location) && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={15} className="text-slate-400" />
                  {opening.location || opening.company.location}
                </span>
              )}
              {opening?.compensation && (
                <span className="inline-flex items-center gap-1.5">
                  <IndianRupee size={15} className="text-slate-400" />
                  {opening.compensation}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {opening?.id && (
              <Link
                href={`/student/openings/${opening.id}`}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                View opening
                <ArrowUpRight size={15} />
              </Link>
            )}
            {application.canWithdraw && (
              <Action secondary onClick={() => setWithdrawOpen(true)}>
                Withdraw application
              </Action>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-sm text-slate-600">
          <span className="inline-flex items-center gap-2">
            <CalendarClock size={16} className="text-indigo-600" />
            <span className="font-medium text-slate-800">Submitted:</span>
            {formatIstDateTime(application.submittedAt)}
          </span>
          {opening?.workMode && (
            <span>
              <span className="font-medium text-slate-800">Mode:</span>{" "}
              {formatEnumLabel(opening.workMode)}
            </span>
          )}
          {opening?.employmentType && (
            <span>
              <span className="font-medium text-slate-800">Type:</span>{" "}
              {formatEnumLabel(opening.employmentType)}
            </span>
          )}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">
            Submitted résumé
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            The exact résumé attached when this application was submitted.
          </p>

          {resumeTitle || resumeFilename ? (
            <div className="mt-4 flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <FileText size={20} className="mt-0.5 shrink-0 text-indigo-600" />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-semibold text-slate-900">
                  {resumeTitle || "Submitted résumé"}
                </p>
                {resumeFilename && (
                  <p className="truncate text-xs text-slate-600">
                    {resumeFilename}
                    {resumeSize != null ? ` · ${formatFileSize(resumeSize)}` : ""}
                  </p>
                )}
                {submittedResume?.downloadUrl ? (
                  <a
                    href={submittedResume.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:underline"
                  >
                    <ExternalLink size={14} />
                    Open / Download PDF
                  </a>
                ) : (
                  <p className="mt-1 text-xs text-slate-500">
                    Download link is currently unavailable.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-500">
              No résumé attachment details available for this application.
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Eligibility at submission
            </h2>
            <EligibilityBadge status={application.eligibilityStatus} />
          </div>

          {eligibilityReasons.length > 0 ? (
            <ul
              className={`mt-4 list-disc space-y-1.5 rounded-xl p-4 pl-8 text-sm ${
                application.eligibilityStatus === "INELIGIBLE"
                  ? "bg-rose-50 text-rose-900"
                  : application.eligibilityStatus === "NEEDS_REVIEW"
                    ? "bg-amber-50 text-amber-900"
                    : "bg-emerald-50 text-emerald-900"
              }`}
            >
              {eligibilityReasons.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-slate-600">
              No additional eligibility notes were recorded for this application.
            </p>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">
          Status history
        </h2>

        {statusHistory.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            No status updates recorded yet.
          </p>
        ) : (
          <ol className="mt-4 space-y-4 border-l-2 border-indigo-100 pl-4">
            {statusHistory.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-start justify-between gap-2 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <ApplicationStatusBadge status={entry.newStatus} />
                  {entry.oldStatus && (
                    <span className="text-xs text-slate-500">
                      from {formatEnumLabel(entry.oldStatus)}
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-500">
                  {formatIstDateTime(entry.createdAt)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {interviews.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Scheduled interviews
            </h2>
            <Link
              href="/student/interviews"
              className="text-xs font-semibold text-indigo-700 hover:underline"
            >
              View all interviews
            </Link>
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {interviews.map((interview) => {
              const showJoinLink =
                interview.status !== "CANCELLED" &&
                interview.mode !== "OFFLINE" &&
                Boolean(interview.meetingLink);

              return (
                <div
                  key={interview.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="space-y-1 text-sm">
                    <p className="font-semibold text-slate-900">
                      Round {interview.roundNumber} · {interview.title}
                    </p>
                    <p className="text-xs text-slate-600">
                      {formatIstTimeRange(interview.scheduledAt, interview.endAt)} ·{" "}
                      {formatEnumLabel(interview.mode)}
                    </p>
                    {showJoinLink ? (
                      <a
                        href={interview.meetingLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline"
                      >
                        <ExternalLink size={13} />
                        Join meeting
                      </a>
                    ) : (
                      interview.venue &&
                      interview.status !== "CANCELLED" && (
                        <p className="text-xs text-slate-500">
                          Venue: {interview.venue}
                        </p>
                      )
                    )}
                  </div>
                  <Badge tone={getInterviewStatusTone(interview.status)}>
                    {formatEnumLabel(interview.status)}
                  </Badge>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {withdrawOpen && (
        <WithdrawApplicationDialog
          application={application}
          onClose={() => setWithdrawOpen(false)}
          onWithdrawn={handleWithdrawn}
        />
      )}
    </div>
  );
}
