"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  Files,
  FileText,
  GraduationCap,
  RefreshCw,
  User,
} from "lucide-react";
import { requestJson, requestPage } from "@/lib/api-client";
import { Badge } from "@/components/shared/recruitment-ui";
import { ApplicationStatusBadge } from "@/components/student/eligibility-badge";
import { FIELD_LABELS } from "@/features/student/profile-utils";
import {
  canJoinInterview,
  formatIstDate,
  formatIstTimeRange,
  getInterviewStatusTone,
  getReadyResumes,
} from "@/features/student/recruitment-utils";

const INITIAL_WIDGET = { loading: true, error: "", data: null };

function WidgetError({ message, onRetry, compact = false }) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 ${
        compact ? "px-2.5 py-1.5 text-xs" : "p-3 text-sm"
      }`}
    >
      <span className="truncate">{message || "Could not load data."}</span>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex shrink-0 items-center gap-1 font-semibold underline hover:text-rose-950"
      >
        <RefreshCw size={12} />
        Retry
      </button>
    </div>
  );
}

function KpiCard({ label, icon: Icon, iconBox, href, loading, error, onRetry, value }) {
  return (
    <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <Link
            href={href}
            className="text-xs font-medium text-slate-500 hover:text-indigo-600"
          >
            {label}
          </Link>
          {loading ? (
            <div className="mt-2 h-8 w-16 animate-pulse rounded-md bg-slate-100" />
          ) : error ? (
            <div className="mt-2">
              <WidgetError message="Failed" onRetry={onRetry} compact />
            </div>
          ) : (
            <Link
              href={href}
              className="mt-2 block text-2xl font-bold text-slate-900 hover:text-indigo-700"
            >
              {value}
            </Link>
          )}
        </div>
        <Link
          href={href}
          aria-label={label}
          className={`grid size-10 shrink-0 place-items-center rounded-xl ${iconBox}`}
        >
          <Icon size={19} />
        </Link>
      </div>
    </div>
  );
}

export default function StudentDashboardView() {
  const [profileState, setProfileState] = useState(INITIAL_WIDGET);
  const [resumesState, setResumesState] = useState(INITIAL_WIDGET);
  const [openingsState, setOpeningsState] = useState(INITIAL_WIDGET);
  const [applicationsState, setApplicationsState] = useState(INITIAL_WIDGET);
  const [interviewsState, setInterviewsState] = useState(INITIAL_WIDGET);

  const loadProfile = useCallback(async (signal) => {
    setProfileState((prev) => ({ ...prev, loading: true, error: "" }));
    try {
      const res = await requestJson("v1/student/profile", { signal });
      setProfileState({ loading: false, error: "", data: res?.data ?? null });
    } catch (err) {
      if (err?.name === "AbortError") return;
      setProfileState({
        loading: false,
        error: err?.message || "Could not load profile status.",
        data: null,
      });
    }
  }, []);

  const loadResumes = useCallback(async (signal) => {
    setResumesState((prev) => ({ ...prev, loading: true, error: "" }));
    try {
      const res = await requestJson("v1/student/resumes", { signal });
      const list = Array.isArray(res?.data?.resumes) ? res.data.resumes : [];
      setResumesState({ loading: false, error: "", data: getReadyResumes(list) });
    } catch (err) {
      if (err?.name === "AbortError") return;
      setResumesState({
        loading: false,
        error: err?.message || "Could not load resumes.",
        data: null,
      });
    }
  }, []);

  const loadOpenings = useCallback(async (signal) => {
    setOpeningsState((prev) => ({ ...prev, loading: true, error: "" }));
    try {
      const page = await requestPage(
        "v1/student/openings",
        { page: 1, pageSize: 1, filters: {} },
        signal
      );
      setOpeningsState({ loading: false, error: "", data: page });
    } catch (err) {
      if (err?.name === "AbortError") return;
      setOpeningsState({
        loading: false,
        error: err?.message || "Could not load openings count.",
        data: null,
      });
    }
  }, []);

  const loadApplications = useCallback(async (signal) => {
    setApplicationsState((prev) => ({ ...prev, loading: true, error: "" }));
    try {
      const page = await requestPage(
        "v1/student/applications",
        { page: 1, pageSize: 5, filters: {} },
        signal
      );
      setApplicationsState({ loading: false, error: "", data: page });
    } catch (err) {
      if (err?.name === "AbortError") return;
      setApplicationsState({
        loading: false,
        error: err?.message || "Could not load applications.",
        data: null,
      });
    }
  }, []);

  const loadInterviews = useCallback(async (signal) => {
    setInterviewsState((prev) => ({ ...prev, loading: true, error: "" }));
    try {
      const page = await requestPage(
        "v1/student/interviews",
        { page: 1, pageSize: 3, filters: { upcoming: true } },
        signal
      );
      setInterviewsState({ loading: false, error: "", data: page });
    } catch (err) {
      if (err?.name === "AbortError") return;
      setInterviewsState({
        loading: false,
        error: err?.message || "Could not load interviews.",
        data: null,
      });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadProfile(controller.signal);
    loadResumes(controller.signal);
    loadOpenings(controller.signal);
    loadApplications(controller.signal);
    loadInterviews(controller.signal);
    return () => controller.abort();
  }, [loadProfile, loadResumes, loadOpenings, loadApplications, loadInterviews]);

  const completion = profileState.data?.completion ?? null;
  const missingFields = Array.isArray(completion?.missingFields)
    ? completion.missingFields
    : [];
  const profileFieldMissing = missingFields.filter((key) => key !== "academics");
  const isPersonalComplete =
    Boolean(completion) && profileFieldMissing.length === 0;
  const isAcademicsComplete =
    Boolean(completion) && !missingFields.includes("academics");
  const readyResumes = Array.isArray(resumesState.data) ? resumesState.data : [];
  const isResumeComplete = !resumesState.loading && !resumesState.error && readyResumes.length > 0;

  const checklist = [
    {
      title: "Complete personal profile",
      detail: profileState.error
        ? "Unable to verify profile details right now."
        : isPersonalComplete
          ? "All required personal fields are saved."
          : profileFieldMissing.length > 0
            ? `Missing: ${profileFieldMissing.map((key) => FIELD_LABELS[key] || key).join(", ")}`
            : "Add enrollment number, phone, branch, batch year, and semester.",
      href: "/student/profile",
      icon: User,
      done: isPersonalComplete,
      loading: profileState.loading,
    },
    {
      title: "Add academic records",
      detail: profileState.error
        ? "Unable to verify academic records right now."
        : isAcademicsComplete
          ? "At least one academic record is saved."
          : "Add at least 1 academic record to unlock applications.",
      href: "/student/academics",
      icon: GraduationCap,
      done: isAcademicsComplete,
      loading: profileState.loading,
    },
    {
      title: "Upload your resume",
      detail: resumesState.error
        ? "Unable to verify uploaded resumes right now."
        : isResumeComplete
          ? `${readyResumes.length} ready PDF resume${readyResumes.length === 1 ? "" : "s"} uploaded.`
          : "Upload and set a default PDF resume (max 5 MB).",
      href: "/student/resumes",
      icon: FileText,
      done: isResumeComplete,
      loading: resumesState.loading,
    },
  ];

  const completedSteps = checklist.filter((item) => item.done).length;

  const activeInterviews = Array.isArray(interviewsState.data?.items)
    ? interviewsState.data.items
    : [];
  const recentApplications = Array.isArray(applicationsState.data?.items)
    ? applicationsState.data.items
    : [];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Profile completion"
          value={completion ? `${completion.percentage}%` : "0%"}
          icon={User}
          iconBox="bg-indigo-50 text-indigo-600"
          href="/student/profile"
          loading={profileState.loading}
          error={profileState.error}
          onRetry={() => loadProfile()}
        />
        <KpiCard
          label="Live openings"
          value={openingsState.data?.profileRequired ? "Set up profile" : openingsState.data?.total ?? 0}
          icon={BriefcaseBusiness}
          iconBox="bg-emerald-50 text-emerald-700"
          href={openingsState.data?.profileRequired ? "/student/profile" : "/student/openings"}
          loading={openingsState.loading}
          error={openingsState.error}
          onRetry={() => loadOpenings()}
        />
        <KpiCard
          label="My applications"
          value={applicationsState.data?.total ?? 0}
          icon={Files}
          iconBox="bg-sky-50 text-sky-600"
          href="/student/applications"
          loading={applicationsState.loading}
          error={applicationsState.error}
          onRetry={() => loadApplications()}
        />
        <KpiCard
          label="Upcoming interviews"
          value={interviewsState.data?.total ?? 0}
          icon={CalendarDays}
          iconBox="bg-amber-50 text-amber-600"
          href="/student/interviews"
          loading={interviewsState.loading}
          error={interviewsState.error}
          onRetry={() => loadInterviews()}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900">
              Getting started checklist
            </h2>
            <span className="text-xs font-medium text-slate-500">
              {completedSteps} of {checklist.length} done
            </span>
          </div>

          {profileState.error && (
            <div className="mt-4">
              <WidgetError
                message={profileState.error}
                onRetry={() => loadProfile()}
              />
            </div>
          )}

          {resumesState.error && (
            <div className="mt-3">
              <WidgetError
                message={resumesState.error}
                onRetry={() => loadResumes()}
              />
            </div>
          )}

          <div className="mt-5 space-y-3">
            {checklist.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-4 transition hover:border-indigo-300 hover:bg-slate-50/70"
                >
                  <div className="flex items-center gap-3.5">
                    <span
                      className={`grid size-9 shrink-0 place-items-center rounded-lg ${
                        item.done
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-indigo-50 text-indigo-600"
                      }`}
                    >
                      <Icon size={17} />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500">{item.detail}</p>
                    </div>
                  </div>
                  {item.loading ? (
                    <span className="size-4 shrink-0 animate-pulse rounded-full bg-slate-200" />
                  ) : (
                    <CheckCircle2
                      size={18}
                      className={`shrink-0 ${
                        item.done ? "text-emerald-600" : "text-slate-300"
                      }`}
                    />
                  )}
                </Link>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Upcoming interviews
            </h2>
            <Link
              href="/student/interviews"
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              View all
            </Link>
          </div>

          <div className="mt-4">
            {interviewsState.loading ? (
              <div className="space-y-3">
                <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
                <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
              </div>
            ) : interviewsState.error ? (
              <WidgetError
                message={interviewsState.error}
                onRetry={() => loadInterviews()}
              />
            ) : activeInterviews.length === 0 ? (
              <p className="mt-6 text-center text-sm text-slate-500">
                No active interviews scheduled right now.
              </p>
            ) : (
              <ul className="space-y-3">
                {activeInterviews.map((interview) => {
                  const opening = interview.application?.opening;
                  const joinable = canJoinInterview(interview);
                  return (
                    <li
                      key={interview.id}
                      className="rounded-xl border border-slate-200 p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {opening?.title || interview.title}
                          </p>
                          <p className="text-xs text-slate-500">
                            Round {interview.roundNumber} · {interview.title}
                          </p>
                        </div>
                        <Badge tone={getInterviewStatusTone(interview.status)}>
                          {interview.status}
                        </Badge>
                      </div>
                      <p className="mt-2 text-xs text-slate-600">
                        {formatIstTimeRange(interview.scheduledAt, interview.endAt)}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-slate-500">
                          {interview.mode === "ONLINE"
                            ? "Online"
                            : interview.venue || "Offline"}
                        </span>
                        {joinable ? (
                          <a
                            href={interview.meetingLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
                          >
                            Join
                            <ExternalLink size={12} />
                          </a>
                        ) : (
                          <Link
                            href="/student/interviews"
                            className="font-semibold text-indigo-600 hover:underline"
                          >
                            Details
                          </Link>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Recent applications
          </h2>
          <Link
            href="/student/applications"
            className="text-xs font-semibold text-indigo-600 hover:underline"
          >
            View all
          </Link>
        </div>

        <div className="mt-4">
          {applicationsState.loading ? (
            <div className="space-y-3">
              <div className="h-12 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-12 animate-pulse rounded-xl bg-slate-100" />
            </div>
          ) : applicationsState.error ? (
            <WidgetError
              message={applicationsState.error}
              onRetry={() => loadApplications()}
            />
          ) : recentApplications.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">
              You haven&apos;t applied to any openings yet.{" "}
              <Link
                href={applicationsState.data?.profileRequired ? "/student/profile" : "/student/openings"}
                className="font-semibold text-indigo-600 hover:underline"
              >
                {applicationsState.data?.profileRequired ? "Create your profile" : "Browse openings"}
              </Link>
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentApplications.map((application) => (
                <li
                  key={application.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/student/applications/${application.id}`}
                      className="inline-flex items-center gap-1 text-sm font-semibold text-slate-900 hover:text-indigo-700 hover:underline"
                    >
                      {application.opening?.title || "Application"}
                      <ArrowUpRight size={14} className="shrink-0 text-slate-400" />
                    </Link>
                    <p className="text-xs text-slate-500">
                      {application.opening?.company?.name || "—"} · Submitted{" "}
                      {formatIstDate(application.submittedAt)} IST
                    </p>
                  </div>
                  <ApplicationStatusBadge status={application.status} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
