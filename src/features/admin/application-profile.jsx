"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Download, FileText, GraduationCap, ListChecks, ShieldAlert } from "lucide-react";
import { Action, Badge, Dialog, Field } from "@/components/shared/recruitment-ui";
import { formatIST } from "./dates";
import { eligibilityExplanation, resumeExpired } from "./review-plan";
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
  const [expired, setExpired] = useState(app.id === "application-6");
  if (expired)
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        Sample link expired
        <Action secondary onClick={() => setExpired(false)}>
          Renew résumé link
        </Action>
      </div>
    );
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

function LiveResume({ resume, renew }) {
  const expires = resume?.downloadUrlExpiresAt;
  const [expired, setExpired] = useState(() => resumeExpired(expires));
  useEffect(() => {
    if (!expires || expired) return;
    const timer = setTimeout(() => setExpired(true), Math.max(0, Date.parse(expires) - Date.now()));
    return () => clearTimeout(timer);
  }, [expires, expired]);
  if (!resume) return <span className="text-sm text-slate-500">No resume attached</span>;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      {expired || !resume.downloadUrl ? (
        <span>Résumé link unavailable or expired.</span>
      ) : (
        <a
          className="create gap-2"
          href={resume.downloadUrl}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => {
            if (resumeExpired(expires)) {
              e.preventDefault();
              setExpired(true);
            }
          }}
        >
          <Download size={16} />
          {resume.title || resume.originalName || "Download resume"}
        </a>
      )}
      <Action secondary onClick={renew}>
        Renew résumé link
      </Action>
    </div>
  );
}

function Override({ app, onUpdated }) {
  const { preview, role, save, saving, setSaving, notify, permissions } = useAdmin();
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideStatus, setOverrideStatus] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [error, setError] = useState("");
  if (!permissions.finalSelection) return null;
  const current = preview
    ? { Eligible: "ELIGIBLE", Pending: "NEEDS_REVIEW", Ineligible: "INELIGIBLE" }[app.eligibility]
    : app.eligibilityStatus;
  const close = () => {
    if (!saving) {
      setOverrideOpen(false);
      setError("");
      setOverrideReason("");
      setOverrideStatus("");
    }
  };
  async function submit(event) {
    event.preventDefault();
    if (saving || !overrideStatus || overrideReason.trim().length < 3 || current === overrideStatus)
      return;
    const payload = { eligibilityStatus: overrideStatus, reason: overrideReason.trim() };
    if (preview) {
      const result = await save(
        { type: "override", role, id: app.id, ...payload },
        "Eligibility updated.",
      );
      if (result) close();
      else setError("Override failed. Check the reason and try again.");
      return;
    }
    setSaving(true);
    try {
      await overrideAdminApplicationEligibility(app.id, payload);
      notify("Eligibility overridden and audited.");
      onUpdated();
    } catch (err) {
      if ([401, 403].includes(err.status)) onUpdated();
      else setError(err.fields?.reason ?? err.message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <Action secondary disabled={saving} onClick={() => setOverrideOpen(true)}>
        <ShieldAlert size={16} /> Override eligibility
      </Action>
      {overrideOpen && (
        <Dialog title="Override application eligibility" close={close}>
          <form className="space-y-4" onSubmit={submit}>
            <Field
              label="New eligibility status"
              options={[
                { value: "", label: "Choose a different status" },
                ...["ELIGIBLE", "NEEDS_REVIEW", "INELIGIBLE"].filter((value) => value !== current),
              ]}
              value={overrideStatus}
              required
              onChange={(e) => setOverrideStatus(e.target.value)}
            />
            <Field
              label="Override reason (audited)"
              multiline
              rows={3}
              minLength={3}
              maxLength={2000}
              required
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
            />
            {error && (
              <p className="text-sm text-rose-700" role="alert">
                {error}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-3">
              <Action secondary disabled={saving} onClick={close}>
                Cancel
              </Action>
              <Action
                type="submit"
                disabled={saving || !overrideStatus || overrideReason.trim().length < 3}
              >
                Apply override
              </Action>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}

export function ApplicationProfile({ app, onUpdated, children }) {
  const { base, preview } = useAdmin();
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

              <Override app={app} />
              {app.overrides?.map((entry, index) => (
                <p className="break-words text-sm" key={index}>
                  Staff override · {entry.eligibility} · {entry.reason} · {formatIST(entry.time)}
                </p>
              ))}
            </section>
          </div>
          <section className="panel p-5 sm:p-6">
            <h2>Status history</h2>
            <ol className="ml-2 mt-5 space-y-5 border-l border-indigo-200">
              {app.history.map((event, index) => (
                <li key={index} className="flex flex-wrap items-center gap-3 text-sm">
                  <span className="-ml-1.5 size-3 rounded-full bg-indigo-500" />
                  {event.status}
                  {event.remarks && <span className="break-words">Staff note · {event.remarks}</span>}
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
    Branch: studentSnap.branchName || "Unavailable",
    Graduation: studentSnap.batchYear ?? "Unavailable",
    Semester: studentSnap.currentSemester ?? "Unavailable",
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
              {app.student?.email || studentSnap.email} ·{" "}
              {app.student?.enrollmentNumber || studentSnap.enrollmentNumber}
            </p>
          </div>
          <LiveResume resume={app.resume} renew={onUpdated} />
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-5">
          <h2>
            {app.opening?.title} · {app.opening?.company?.name}
          </h2>
          <span className="text-sm text-slate-500">Submitted {formatIST(app.submittedAt)}</span>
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
              <p className="text-sm text-slate-700">{eligibilityExplanation(app.eligibilityStatus)}</p>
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
                      by {item.actorEmail || "staff"} on {formatIST(item.overriddenAt)}
                      {item.reason && <p className="mt-1 text-slate-700">{item.reason}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <Override app={app} onUpdated={onUpdated} />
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
                  <time className="ml-auto text-xs text-slate-500">{formatIST(event.createdAt)}</time>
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
    </>
  );
}
