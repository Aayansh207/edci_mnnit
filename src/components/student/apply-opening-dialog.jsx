"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FileText, Loader2, Upload } from "lucide-react";
import { requestJson, sendJson } from "@/lib/api-client";
import { Action, Badge, Dialog, Field } from "@/components/shared/recruitment-ui";
import { ErrorNotice } from "@/components/shared/request-states";
import { formatFileSize } from "@/features/student/resumes-utils";
import {
  formatEnumLabel,
  getReadyResumes,
  pickDefaultResumeId,
} from "@/features/student/recruitment-utils";
import { EligibilityBadge } from "./eligibility-badge";

export function ApplyOpeningDialog({ opening, onClose, onApplied }) {
  const [resumes, setResumes] = useState([]);
  const [resumeId, setResumeId] = useState("");
  const [loadingResumes, setLoadingResumes] = useState(true);
  const [resumeError, setResumeError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const loadResumes = useCallback(async (signal) => {
    setLoadingResumes(true);
    setResumeError("");
    setResumes([]);
    setResumeId("");
    try {
      const res = await requestJson("v1/student/resumes", { signal });
      const ready = getReadyResumes(res.data?.resumes || []);
      setResumes(ready);
      setResumeId(pickDefaultResumeId(ready));
    } catch (err) {
      if (err?.name === "AbortError") return;
      setResumeError(err?.message || "Could not load your uploaded resumes.");
    } finally {
      if (!signal?.aborted) {
        setLoadingResumes(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setSubmitError("");
    loadResumes(controller.signal);
    return () => controller.abort();
  }, [opening?.id, loadResumes]);

  const selectedResume = resumes.find((item) => item.id === resumeId) || null;
  const eligibilityStatus = opening?.eligibility?.status;
  const eligibilityReasons = opening?.eligibility?.reasons || [];

  async function handleSubmit(event) {
    event.preventDefault();
    if (!opening?.id || !resumeId || submittingRef.current) return;

    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError("");

    try {
      const res = await sendJson(`v1/student/openings/${opening.id}/apply`, "POST", {
        resumeId,
      });
      const application = res.data?.application || null;
      await onApplied?.(application);
    } catch (err) {
      setSubmitError(err?.message || "Unable to submit application. Please try again.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  function handleClose() {
    if (submittingRef.current) return;
    onClose?.();
  }

  return (
    <Dialog title={`Apply · ${opening?.title || "Opening"}`} close={handleClose}>
      <div className="space-y-4 text-sm text-slate-700">
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-slate-900">
              {opening?.company?.name || "Company"}
            </p>
            {eligibilityStatus && <EligibilityBadge status={eligibilityStatus} />}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {formatEnumLabel(opening?.employmentType)} · {formatEnumLabel(opening?.workMode)}
            {opening?.location || opening?.company?.location
              ? ` · ${opening.location || opening.company.location}`
              : ""}
          </p>
        </div>

        {eligibilityReasons.length > 0 && (
          <div
            className={`rounded-lg p-3 text-xs ${
              eligibilityStatus === "INELIGIBLE"
                ? "bg-rose-50 text-rose-800"
                : "bg-amber-50 text-amber-900"
            }`}
          >
            <strong className="font-semibold">Eligibility notes:</strong>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {eligibilityReasons.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          </div>
        )}

        {submitError && <ErrorNotice dismiss={() => setSubmitError("")}>{submitError}</ErrorNotice>}

        <form onSubmit={handleSubmit} className="space-y-4 border-t border-slate-100 pt-4">
          {loadingResumes ? (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-4 text-xs text-slate-600"
            >
              <Loader2 size={16} className="animate-spin text-indigo-600" />
              Loading your ready PDF resumes…
            </div>
          ) : resumeError ? (
            <ErrorNotice retry={() => loadResumes()}>{resumeError}</ErrorNotice>
          ) : resumes.length === 0 ? (
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
              <p className="font-medium">No ready PDF resume found.</p>
              <p className="text-xs text-amber-800">
                Upload a PDF resume in your account before submitting this application.
              </p>
              <Link
                href="/student/resumes"
                onClick={handleClose}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline"
              >
                <Upload size={14} />
                Go to resumes
              </Link>
            </div>
          ) : (
            <>
              <Field
                label="Select resume to submit"
                options={resumes.map((r) => ({
                  value: r.id,
                  label: r.isDefault ? `${r.title} (Default)` : r.title,
                }))}
                value={resumeId}
                onChange={(e) => setResumeId(e.target.value)}
                disabled={submitting}
                required
              />

              {selectedResume && (
                <div className="flex items-start gap-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
                  <FileText size={18} className="mt-0.5 shrink-0 text-indigo-600" />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        {selectedResume.title}
                      </span>
                      {selectedResume.isDefault && <Badge tone="blue">Default</Badge>}
                    </div>
                    <p className="truncate text-xs text-slate-600">
                      {selectedResume.file?.originalName || "PDF document"}
                      {selectedResume.file?.sizeBytes != null
                        ? ` · ${formatFileSize(selectedResume.file.sizeBytes)}`
                        : ""}
                    </p>
                  </div>
                </div>
              )}
            </>
          )}

          <div className="flex justify-end gap-3 pt-1">
            <Action secondary disabled={submitting} onClick={handleClose}>
              Cancel
            </Action>
            <Action
              type="submit"
              disabled={
                submitting ||
                loadingResumes ||
                Boolean(resumeError) ||
                resumes.length === 0 ||
                !resumeId
              }
            >
              {submitting ? "Submitting…" : "Confirm & apply"}
            </Action>
          </div>
        </form>
      </div>
    </Dialog>
  );
}
