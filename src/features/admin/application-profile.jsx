"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Download, FileText, GraduationCap, ListChecks, ShieldAlert } from "lucide-react";
import { Action, Badge, Dialog, Field } from "@/components/shared/recruitment-ui";
import { useAdmin } from "./workspace";
import { overrideAdminApplicationEligibility } from "./admin-api-service";

export function Eligibility({ value }) {
  const normalized = String(value || "").toUpperCase();
  const tone =
    normalized === "ELIGIBLE"
      ? "green"
      : normalized === "PENDING" || normalized === "NEEDS_REVIEW"
        ? "amber"
        : "red";
  return <Badge tone={tone}>{String(value).replaceAll("_", " ")}</Badge>;
}

function PreviewResume({ app }) {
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

function LiveResume({ resume }) {
  if (!resume?.downloadUrl) {
    return <span className="text-sm text-slate-500">No resume attached</span>;
  }
  return (
    <a
      className="create gap-2"
      href={resume.downloadUrl}
      target="_blank"
      rel="noreferrer"
    >
      <Download size={16} />
      {resume.title || resume.originalName || "Download resume"}
    </a>
  );
}

export function ApplicationProfile({ app, onUpdated, children }) {
  const { base, preview, permissions, setSaving, notify, fail } = useAdmin();
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideStatus, setOverrideStatus] = useState(app.eligibilityStatus || "ELIGIBLE");
  const [overrideReason, setOverrideReason] = useState("");

  if (preview) {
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
            <PreviewResume app={app} />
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

  const snapshot = app.eligibilitySnapshot || {};
  const studentSnap = snapshot.studentSnapshot || {};
  const studentEval = snapshot.student || {};
  const scoreLabel =
    studentEval.percentageOrCgpa != null
      ? studentEval.gradeScale === "PERCENT_100"
        ? `${studentEval.percentageOrCgpa}%`
        : studentEval.gradeScale === "CGPA_10"
          ? `${studentEval.percentageOrCgpa} / 10`
          : `${studentEval.percentageOrCgpa} (scale unset)`
      : "Unavailable";
  const facts = {
    Branch: studentSnap.branchName || app.student?.branch?.name || "—",
    Graduation: studentSnap.batchYear ?? app.student?.batchYear ?? "—",
    Semester: studentSnap.currentSemester ?? app.student?.currentSemester ?? "—",
    Score: scoreLabel,
    "Active backlogs": studentEval.backlogs ?? "Unavailable",
    "Verification status": studentEval.academicVerificationStatus || "Unavailable",
  };
  const overrides = Array.isArray(snapshot.overrides) ? snapshot.overrides : [];
  const reasons = Array.isArray(app.eligibilityReasons) ? app.eligibilityReasons : [];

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
              <h1>{app.student?.fullName || studentSnap.fullName || "Applicant"}</h1>
              <Badge>{app.status.replaceAll("_", " ")}</Badge>
            </div>
            <p className="mt-2 break-words text-sm text-slate-600">
              {app.student?.email || studentSnap.email} · {app.student?.enrollmentNumber || studentSnap.enrollmentNumber}
            </p>
          </div>
          <LiveResume resume={app.resume} />
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-5">
          <h2>
            {app.opening?.title} · {app.opening?.company?.name}
          </h2>
          <span className="text-sm text-slate-500">
            Submitted {new Date(app.submittedAt).toLocaleString("en-IN")}
          </span>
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
              <Eligibility value={app.eligibilityStatus} />
            </div>
            {reasons.length > 0 ? (
              <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                {reasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-700">All configured eligibility rules satisfied.</p>
            )}
            {overrides.length > 0 && (
              <div className="space-y-2 border-t border-slate-100 pt-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Internal override history (staff-only)
                </h3>
                <ul className="space-y-2 text-xs text-slate-600">
                  {overrides.map((item, idx) => (
                    <li key={idx} className="rounded-lg bg-slate-50 p-2.5">
                      <span className="font-medium text-slate-800">
                        {item.previousStatus} → {item.newStatus}
                      </span>{" "}
                      by {item.actorEmail || "staff"} on{" "}
                      {new Date(item.overriddenAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                      {item.reason && <p className="mt-1 text-slate-700">{item.reason}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {permissions.finalSelection && (
              <div className="pt-2">
                <Action secondary onClick={() => setOverrideOpen(true)}>
                  <ShieldAlert size={16} />
                  Override eligibility
                </Action>
              </div>
            )}
          </section>
        </div>
        <section className="panel p-5 sm:p-6">
          <h2>Status history</h2>
          <ol className="ml-2 mt-5 space-y-5 border-l border-indigo-200">
            {(app.statusHistory || []).map((event) => (
              <li key={event.id} className="space-y-1 pl-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="-ml-[1.15rem] size-3 rounded-full bg-indigo-500" />
                  <span className="font-medium">{event.newStatus.replaceAll("_", " ")}</span>
                  <time className="ml-auto text-xs text-slate-500">
                    {new Date(event.createdAt).toLocaleDateString("en-IN")}
                  </time>
                </div>
                {event.remarks && (
                  <p className="text-xs text-slate-600">
                    <span className="font-medium text-slate-500">Internal: </span>
                    {event.remarks}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </section>
      </div>
      <section className="panel space-y-4 p-5 sm:p-6">
        <h2>Review actions</h2>
        {children}
      </section>
      {overrideOpen && (
        <Dialog title="Override application eligibility" close={() => setOverrideOpen(false)}>
          <form
            className="space-y-4"
            onSubmit={async (event) => {
              event.preventDefault();
              if (overrideReason.trim().length < 3) {
                fail("Override reason must be at least 3 characters.");
                return;
              }
              setSaving(true);
              try {
                const updated = await overrideAdminApplicationEligibility(app.id, {
                  eligibilityStatus: overrideStatus,
                  reason: overrideReason,
                });
                onUpdated?.(updated);
                setOverrideOpen(false);
                setOverrideReason("");
                notify("Eligibility overridden and audited.");
              } catch (err) {
                fail(err?.message || "Unable to override eligibility.");
              } finally {
                setSaving(false);
              }
            }}
          >
            <Field
              label="New eligibility status"
              options={[
                { value: "ELIGIBLE", label: "ELIGIBLE" },
                { value: "NEEDS_REVIEW", label: "NEEDS REVIEW" },
                { value: "INELIGIBLE", label: "INELIGIBLE" },
              ]}
              value={overrideStatus}
              onChange={(e) => setOverrideStatus(e.target.value)}
            />
            <Field
              label="Override reason (audited)"
              multiline
              rows={3}
              required
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
            />
            <div className="flex justify-end gap-3">
              <Action secondary onClick={() => setOverrideOpen(false)}>
                Cancel
              </Action>
              <Action type="submit">Apply override</Action>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
