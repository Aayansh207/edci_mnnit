"use client";

import { Building2, BriefcaseBusiness, Files, CalendarDays } from "lucide-react";
import Link from "next/link";
import { useAdmin } from "./workspace";
import { localDate } from "./sample-data";
import { Badge, DataTable } from "@/components/shared/recruitment-ui";

export default function Overview() {
  const { base, data, permissions } = useAdmin();
  const { companies, openings, applications, interviews } = data;
  const scheduled = interviews
    .filter((item) => item.status === "Scheduled")
    .sort((a, b) => a.time.localeCompare(b.time));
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
      openings.filter((o) => o.status === "Published").length,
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
    <>
      <div className="heading">
        <h1>Recruitment overview</h1>
        <p className="text-sm text-slate-500">
          {new Date().toLocaleDateString("en-IN", { dateStyle: "full" })}
        </p>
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
            <span className="text-xs text-slate-500">Last 7 days</span>
          </div>
          <div className="mt-7 flex h-44 items-end justify-around gap-2">
            {days.map((day) => (
              <div
                key={day.label}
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
          {!scheduled.length && <p className="py-6 text-slate-500">No interviews scheduled.</p>}
          {scheduled.slice(0, 3).map((item) => {
            const date = new Date(item.time);
            return (
              <Link
                key={item.id}
                href={base + "/interviews/" + item.id}
                className="mt-5 flex items-center gap-4 hover:text-indigo-700"
              >
                <div className="w-14 rounded-xl bg-indigo-50 py-2 text-center text-xs font-semibold text-indigo-700">
                  {date.toLocaleDateString("en-IN", { month: "short" })}
                  <span className="block text-lg">{date.getDate()}</span>
                </div>
                <div>
                  <strong className="text-sm">
                    {applications.find((app) => app.id === item.applicationId)?.name}
                  </strong>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.round} ·{" "}
                    {date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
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
          rows={applications.slice(0, 5)}
          renderRow={(app) => {
            const opening = openings.find((item) => item.id === app.openingId);
            return (
              <>
                <td>
                  <Link className="text-link" href={base + "/applications/" + app.id}>
                    {app.name}
                  </Link>
                </td>
                <td>{opening.title}</td>
                <td>{companies.find((c) => c.id === opening.companyId)?.name}</td>
                <td>
                  <Badge>{app.status}</Badge>
                </td>
                <td>{app.date}</td>
              </>
            );
          }}
        />
      </section>
    </>
  );
}
