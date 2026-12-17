"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Download, FileText, GraduationCap, ListChecks } from "lucide-react";
import { Action, Badge, Dialog } from "@/components/shared/recruitment-ui";
import { useAdmin } from "./workspace";

export function Eligibility({ value }) {
  return (
    <Badge tone={value === "Eligible" ? "green" : value === "Pending" ? "amber" : "red"}>{value}</Badge>
  );
}

function Resume({ app }) {
  const [open, setOpen] = useState(false);
  if (app.resumeUrl?.startsWith("https://"))
    return (
      <a className="text-link" href={app.resumeUrl} target="_blank" rel="noreferrer">
        View resume
      </a>
    );
  if (!app.resume) return <span className="text-sm text-slate-500">No resume available</span>;
  const { project, summary, skills } = app.resume;
  const education = app.degree + " · " + app.branch + " · Class of " + app.batch;
  const lines = [
    app.name,
    app.email,
    "",
    "EDUCATION",
    "MNNIT Allahabad",
    education,
    "CGPA " + app.cgpa + " / 10",
    "",
    "SKILLS",
    skills.join(", "),
    "",
    "PROJECT",
    project,
    summary,
  ];
  return (
    <>
      <Action secondary onClick={() => setOpen(true)}>
        <FileText />
        Preview resume
      </Action>
      {open && (
        <Dialog title="Sample resume" close={() => setOpen(false)}>
          <article className="space-y-5 rounded-lg border border-slate-200 p-5 text-sm text-slate-700">
            <header className="border-b border-slate-200 pb-4">
              <h3 className="text-2xl font-bold text-slate-900">{app.name}</h3>
              {app.email}
            </header>
            <section>
              <h4 className="mb-1 font-semibold text-indigo-700">Education</h4>MNNIT Allahabad
              <p>{education}</p>CGPA {app.cgpa} / 10
            </section>
            <section>
              <h4 className="mb-1 font-semibold text-indigo-700">Skills</h4>
              {skills.join(", ")}
            </section>
            <section>
              <h4 className="mb-1 font-semibold text-indigo-700">Project</h4>
              <strong>{project}</strong>
              <p>{summary}</p>
            </section>
          </article>
          <a
            className="create mt-5 gap-2"
            download={app.name.replaceAll(" ", "-") + "-resume.txt"}
            href={"data:text/plain;charset=utf-8," + encodeURIComponent(lines.join("\n"))}
          >
            <Download size={16} />
            Download resume (.txt)
          </a>
        </Dialog>
      )}
    </>
  );
}

export function ApplicationProfile({ app, children }) {
  const { base } = useAdmin();
  const facts = {
    Program: app.degree,
    Branch: app.branch,
    Graduation: app.batch,
    Semester: app.semester,
    CGPA: app.cgpa + " / 10",
    "Active backlogs": app.backlogs,
  };
  return (
    <>
      <Link href={base + "/applications"} className="text-link inline-flex items-center gap-2">
        <ArrowLeft size={16} />
        Back to applications
      </Link>
      <section className="panel p-5 sm:p-6">
        <div className="heading">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1>{app.name}</h1>
              <Badge>{app.status}</Badge>
            </div>
            <p className="mt-2 break-words text-sm text-slate-600">
              {app.email} · {app.enrollment}
            </p>
          </div>
          <Resume app={app} />
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-5">
          <h2>
            {app.opening} · {app.company}
          </h2>
          <span className="text-sm text-slate-500">Submitted {app.date}</span>
        </div>
      </section>
      <div className="grid items-start gap-5 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-5">
          <section className="panel p-5 sm:p-6">
            <h2 className="flex items-center gap-2">
              <GraduationCap size={20} className="text-indigo-600" />
              Academic snapshot
            </h2>
            <dl className="mt-5 grid grid-cols-2 gap-5 sm:grid-cols-3">
              {Object.entries(facts).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-slate-500">{label}</dt>
                  <dd className="mt-1 font-medium">{value ?? "Unavailable"}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="panel space-y-4 p-5 sm:p-6">
            <div className="heading">
              <h2 className="flex items-center gap-2">
                <ListChecks size={20} className="text-indigo-600" />
                Eligibility
              </h2>
              <Eligibility value={app.eligibility} />
            </div>
            <p className="text-sm text-slate-700">{app.reason}</p>
            <p className="flex flex-wrap justify-between gap-2 text-sm text-slate-600">
              Transcript <strong>{app.transcript}</strong>
            </p>
          </section>
        </div>
        <section className="panel p-5 sm:p-6">
          <h2>Status history</h2>
          <ol className="ml-2 mt-5 space-y-5 border-l border-indigo-200">
            {app.history.map((event, index) => (
              <li key={index} className="flex flex-wrap items-center gap-3 text-sm">
                <span className="-ml-1.5 size-3 rounded-full bg-indigo-500" />
                {event.status}
                <time className="ml-auto text-slate-500">{event.date}</time>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <section className="panel space-y-4 p-5 sm:p-6">
        <h2>Review actions</h2>
        {children}
      </section>
    </>
  );
}
