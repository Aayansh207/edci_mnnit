"use client";

import { useAdminRequest } from "./use-admin-request";
import { activeInterview } from "./interview-data";
import { acceptingOpening } from "./company-data";
import { Building2, BriefcaseBusiness, Files, CalendarDays } from "lucide-react";
import Link from "next/link";
import { useAdmin } from "./workspace";
import { localDate } from "./dates";
import { fetchAdminDashboard } from "./admin-api-service";
import { Action, Badge, DataTable } from "@/components/shared/recruitment-ui";
import { ErrorNotice, LoadingRecords } from "@/components/shared/request-states";

function PreviewOverview() {
  const { base, data, permissions } = useAdmin();
  const { companies, openings, applications, interviews } = data;
  const scheduled = interviews
    .filter(activeInterview)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const metrics = [
    [
      "companies",
      "Active companies",
      companies.filter((c) => c.active).length,
      Building2,
      "bg-indigo-50 text-indigo-600",
    ],
    [
      "openings",
      "Live openings",
      openings.filter((o) => acceptingOpening(o, companies)).length,
      BriefcaseBusiness,
      "bg-teal-50 text-teal-700",
    ],
    ["applications", "Applications", applications.length, Files, "bg-blue-50 text-blue-600"],
    [
      "interviews",
      "Scheduled interviews",
      scheduled.length,
      CalendarDays,
      "bg-orange-50 text-orange-600",
    ],
  ];
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() + index - 6);
    return {
      label: date.toLocaleDateString("en-IN", { weekday: "short" }),
      count: applications.filter((app) => app.date === localDate(date)).length,
    };
  });
  const max = Math.max(...days.map((day) => day.count), 1);
  return (
    <OverviewContent
      base={base}
      permissions={permissions}
      metrics={metrics}
      days={days}
      max={max}
      upcoming={scheduled
        .filter((item) => new Date(item.scheduledAt) >= new Date())
        .slice(0, 3)
        .map((item) => ({
          id: item.id,
          time: item.scheduledAt,
          round: item.title,
          name: applications.find((app) => app.id === item.applicationId)?.name,
        }))}
      recent={applications.slice(0, 5)}
    />
  );
}

function LiveOverview() {
  const { base, permissions } = useAdmin();
  const { data: summary, loading, error, retry } = useAdminRequest(fetchAdminDashboard);
  if (loading) return <LoadingRecords />;
  if (error) return <ErrorNotice retry={retry}>{error.message}</ErrorNotice>;
  if (!summary) return null;

  const { counts, applicationVolume, upcomingInterviews, recentApplications } = summary;
  const metrics = [
    ["companies", "Active companies", counts.activeCompanies, Building2, "bg-indigo-50 text-indigo-600"],
    ["openings", "Live openings", counts.liveOpenings, BriefcaseBusiness, "bg-teal-50 text-teal-700"],
    ["applications", "Applications", counts.totalApplications, Files, "bg-blue-50 text-blue-600"],
    [
      "interviews",
      "Scheduled interviews",
      counts.scheduledInterviews,
      CalendarDays,
      "bg-orange-50 text-orange-600",
    ],
  ];
  const days = applicationVolume.map((day) => ({
    label: new Date(day.date + "T00:00:00Z").toLocaleDateString("en-IN", {
      weekday: "short",
      timeZone: "UTC",
    }),
    count: day.count,
  }));
  const max = Math.max(...days.map((day) => day.count), 1);

  return (
    <OverviewContent
      base={base}
      permissions={permissions}
      metrics={metrics}
      days={days}
      max={max}
      refresh={retry}
      upcoming={upcomingInterviews.slice(0, 3).map((item) => ({
        id: item.id,
        time: item.scheduledAt,
        round: `Round ${item.roundNumber} · ${item.title}`,
        name: item.studentName,
      }))}
      recent={recentApplications.map((app) => ({
        id: app.id,
        name: app.student?.fullName || "Applicant",
        opening: app.opening?.title || "",
        company: app.opening?.company?.name || "",
        status: app.status.replaceAll("_", " "),
        date: new Date(app.submittedAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }),
      }))}
    />
  );
}

function OverviewContent({ base, permissions, metrics, days, max, upcoming, recent, refresh }) {
  return (
    <>
      <div className="heading">
        <h1>Recruitment overview</h1>
        <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
          {new Date().toLocaleDateString("en-IN", { dateStyle: "full", timeZone: "Asia/Kolkata" })}
          <Action secondary onClick={refresh ?? (() => window.location.reload())}>
            Refresh dashboard
          </Action>
        </div>
      </div>
      <div
        className={`grid grid-cols-2 gap-3 ${permissions.sections.includes("companies") ? "xl:grid-cols-4" : "sm:grid-cols-3"}`}
      >
        {metrics
          .filter(([section]) => permissions.sections.includes(section))
          .map(([section, label, value, Icon, color]) => (
            <Link
              key={label}
              href={base + "/" + section}
              className="panel flex flex-col-reverse items-start justify-between gap-2 p-4 transition hover:border-indigo-300 sm:flex-row sm:items-center sm:p-5"
            >
              <div>
                <p className="text-sm text-slate-500">{label}</p>
                <strong className="mt-1 block text-3xl">{value}</strong>
              </div>
              <span className={`rounded-xl p-3 ${color}`}>
                <Icon size={22} />
              </span>
            </Link>
          ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <section className="panel p-6">
          <div className="heading">
            <h2>Application volume</h2>
            <span className="text-xs text-slate-500">Last 7 days{refresh && " · UTC"}</span>
          </div>
          <div className="mt-7 flex h-44 items-end justify-around gap-2">
            {days.map((day, idx) => (
              <div
                key={day.label + idx}
                className="flex h-full flex-1 flex-col items-center justify-end gap-2 text-xs text-slate-500"
              >
                <span>{day.count}</span>
                <div
                  className="w-3/5 max-w-12 rounded-t-md bg-indigo-500"
                  style={{ height: (day.count / max) * 70 + "%" }}
                />
                {day.label}
              </div>
            ))}
          </div>
        </section>
        <section className="panel p-6">
          <h2>Interview schedule</h2>
          {!upcoming.length && <p className="py-6 text-slate-500">No interviews scheduled.</p>}
          {upcoming.map((item) => {
            const date = new Date(item.time);
            return (
              <Link
                key={item.id}
                href={base + "/interviews/" + item.id}
                className="mt-5 flex items-center gap-4 hover:text-indigo-700"
              >
                <div className="w-14 rounded-xl bg-indigo-50 py-2 text-center text-xs font-semibold text-indigo-700">
                  {date.toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" })}
                  <span className="block text-lg">
                    {date.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" })}
                  </span>
                </div>
                <div>
                  <strong className="text-sm">{item.name}</strong>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.round} ·{" "}
                    {date.toLocaleTimeString("en-IN", {
                      hour: "numeric",
                      minute: "2-digit",
                      timeZone: "Asia/Kolkata",
                    })}{" "}
                    IST
                  </p>
                </div>
              </Link>
            );
          })}
        </section>
      </div>
      <section className="panel">
        <h2 className="p-5">Recent applications</h2>
        <DataTable
          headers={["Applicant", "Opening", "Company", "Status", "Submitted"]}
          rows={recent}
          renderRow={(app) => (
            <>
              <td>
                <Link className="text-link" href={base + "/applications/" + app.id}>
                  {app.name}
                </Link>
              </td>
              <td>{app.opening}</td>
              <td>{app.company}</td>
              <td>
                <Badge>{app.status}</Badge>
              </td>
              <td>{app.date}</td>
            </>
          )}
        />
      </section>
    </>
  );
}

export default function Overview() {
  const { preview } = useAdmin();
  return preview ? <PreviewOverview /> : <LiveOverview />;
}
