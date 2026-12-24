"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Clock3,
  CheckCircle2,
  ChevronRight,
  CircleDashed,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import { requestJson, requestPage } from "@/lib/api-client";
import { Badge } from "@/components/shared/recruitment-ui";
import { ApplicationStatusBadge } from "@/components/student/eligibility-badge";
import { dashboardSetup } from "./dashboard-utils";
import {
  canJoinInterview,
  statusLabel,
  IST_TIMEZONE,
  formatIstDate,
  getInterviewStatusTone,
} from "./recruitment-utils";
import styles from "./student-dashboard.module.css";

const loaders = {
  async profile(signal) {
    const { data } = await requestJson("v1/student/profile", { signal });
    if (!data?.completion) throw new Error("Could not check your profile.");
    return data.completion;
  },
  openings: (signal) => requestPage("v1/student/openings", { page: 1, pageSize: 1 }, signal),
  applications: (signal) => requestPage("v1/student/applications", { page: 1, pageSize: 5 }, signal),
  interviews: (signal) => requestPage(
    "v1/student/interviews",
    { page: 1, pageSize: 3, filters: { upcoming: true } },
    signal
  ),
};

// Each panel can fail or retry without clearing the other records.
function useResource(load) {
  const [state, setState] = useState({ loading: true });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    load(signal).then(
      (data) => {
        if (!signal.aborted) setState({ data });
      },
      (error) => {
        if (!signal.aborted) setState({ error: error?.message || "Could not load data." });
      }
    );
    return () => controller.abort();
  }, [load, attempt]);

  return {
    ...state,
    retry() {
      setState({ loading: true });
      setAttempt((value) => value + 1);
    },
  };
}

function Retry({ resource }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
      <span>{resource.error}</span>
      <button type="button" onClick={resource.retry} className="inline-flex min-h-9 items-center gap-1.5 font-semibold underline">
        <RefreshCw size={14} aria-hidden="true" />
        Retry
      </button>
    </div>
  );
}

function Loading({ label }) {
  return (
    <div role="status" className="space-y-3 py-2 motion-safe:animate-pulse">
      <span className="sr-only">Loading {label}</span>
      <div className="h-3 w-1/3 rounded bg-slate-200" />
      <div className="h-3 w-2/3 rounded bg-slate-100" />
    </div>
  );
}

function Setup({ profile }) {
  if (profile.error) return <Retry resource={profile} />;
  if (profile.loading) return <Loading label="profile" />;

  const { percentage, steps, ready, message } = dashboardSetup(profile.data);
  return (
    <section className={styles.setup} aria-label="Profile completion">
      <div>
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          {ready && <CheckCircle2 size={17} className="text-emerald-600" aria-hidden="true" />}
          {ready ? "Profile complete" : `Profile ${percentage}% complete`}
        </h2>
        {message && <p className="mt-1 text-sm text-slate-600">{message}</p>}
      </div>
      <div className={styles.steps}>
        {steps.map(({ label, href, done }) => (
          <Link key={href} href={href} className={styles.step}>
            {!done && <><CircleDashed size={15} aria-hidden="true" /><span className="sr-only">Required</span></>}
            {label} <ChevronRight size={14} aria-hidden="true" />
          </Link>
        ))}
      </div>
    </section>
  );
}

function Records({ title, href, resource, empty, render }) {
  const { loading, error, data } = resource;
  return (
    <section aria-label={title} className={styles.records}>
      <div className={styles.recordsHeader}>
        <h2 className="flex items-center gap-2 text-base font-bold">
          {title}
          {data && <span className={styles.count}>{data.total}</span>}
        </h2>
        <Link href={href} aria-label={`View all ${title.toLowerCase()}`} className={styles.link}>
          View all <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>
      {loading ? (
        <Loading label={title.toLowerCase()} />
      ) : error ? (
        <Retry resource={resource} />
      ) : data.items.length === 0 ? (
        <p className="py-8 text-sm leading-relaxed text-slate-600">{empty}</p>
      ) : (
        <ul className="divide-y divide-slate-100">{data.items.map(render)}</ul>
      )}
    </section>
  );
}

function applicationRow(application) {
  const { id, opening, submittedAt, status } = application;
  return (
    <li key={id}>
      <Link href={`/student/applications/${id}`} className={styles.application}>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-950">{opening?.title || "Application"}</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {opening?.company?.name && <>{opening.company.name} · </>}
            {formatIstDate(submittedAt)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ApplicationStatusBadge status={status} />
          <ChevronRight size={15} aria-hidden="true" className="text-slate-400" />
        </div>
      </Link>
    </li>
  );
}

const timeOptions = { hour: "numeric", minute: "2-digit", timeZone: IST_TIMEZONE };
const time = new Intl.DateTimeFormat("en-IN", timeOptions);
const calendarDate = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", timeZone: IST_TIMEZONE });

function interviewRow(interview) {
  const opening = interview.application?.opening;
  const start = new Date(interview.scheduledAt);
  const date = calendarDate.formatToParts(start);
  return (
    <li key={interview.id} className={styles.interview}>
      <time dateTime={interview.scheduledAt} className={styles.date} aria-label={formatIstDate(interview.scheduledAt)}>
        <span>{date.find((part) => part.type === "month")?.value}</span>
        <b>{date.find((part) => part.type === "day")?.value}</b>
      </time>
      <div className="min-w-0 space-y-2">
        <h3 className="text-sm font-semibold">{opening?.company?.name || opening?.title || interview.title}</h3>
        <p className="text-xs leading-relaxed text-slate-600">
          {opening?.title && <>{opening.title}<br /></>}Round {interview.roundNumber}
          {interview.title && ` · ${interview.title}`}
        </p>
        <p className="flex items-center gap-1.5 text-xs font-medium">
          <Clock3 size={14} aria-hidden="true" /> {time.format(start)}
          {interview.endAt && ` – ${time.format(new Date(interview.endAt))}`} IST
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
          {interview.status !== "SCHEDULED" && (
            <Badge tone={getInterviewStatusTone(interview.status)}>{statusLabel(interview.status)}</Badge>
          )}
          {canJoinInterview(interview) ? (
            <a href={interview.meetingLink} target="_blank" rel="noopener noreferrer" className={styles.link}>
              Join interview <ExternalLink size={13} aria-hidden="true" />
            </a>
          ) : (
            <>
              <span>{interview.venue || statusLabel(interview.mode)}</span>
              <Link href="/student/interviews" className={styles.link}>Details <ArrowRight size={13} /></Link>
            </>
          )}
        </div>
      </div>
    </li>
  );
}

export default function StudentDashboardView({ name, today }) {
  const profile = useResource(loaders.profile);
  const openings = useResource(loaders.openings);
  const applications = useResource(loaders.applications);
  const interviews = useResource(loaders.interviews);
  const needsProfile = openings.data?.profileRequired || applications.data?.profileRequired || interviews.data?.profileRequired;

  return (
    <div className="space-y-6">
      <div className={styles.welcome}>
        <div>
          <p className={styles.today}>{today}</p>
          <h1>Welcome back, <span>{name}</span></h1>
        </div>
        {openings.error ? (
          <Retry resource={openings} />
        ) : (
          <Link href={needsProfile ? "/student/profile" : "/student/openings"} className={styles.primary}>
            {needsProfile ? "Create profile" : "Browse openings"}
            {openings.data && !needsProfile && <span>{openings.data.total}</span>}
            <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        )}
      </div>
      <Setup profile={profile} />
      <div className={styles.columns}>
        <Records title="Recent applications" href="/student/applications" resource={applications}
          empty="Your applications will appear here after you apply for an opening." render={applicationRow} />
        <Records title="Upcoming interviews" href="/student/interviews" resource={interviews}
          empty="No upcoming interviews. New invitations will appear here." render={interviewRow} />
      </div>
    </div>
  );
}
