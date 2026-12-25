"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FileText, Loader2 } from "lucide-react";
import { requestJson, sendJson } from "@/lib/api-client";
import { Action, Badge, Dialog, Field } from "@/components/shared/recruitment-ui";
import { ErrorNotice } from "@/components/shared/request-states";
import { applicationIssue, openingState } from "@/features/student/opening-state";
import { useOpeningState } from "@/features/student/use-opening-state";
import { formatFileSize } from "@/features/student/resumes-utils";
import {
  formatEnumLabel,
  getReadyResumes,
  pickDefaultResumeId,
} from "@/features/student/recruitment-utils";
import ResumeUploadPanel from "./resume-upload-panel";

export function ApplyOpeningDialog({ opening, onClose, onApplied }) {
  const [resumes, setResumes] = useState([]);
  const [resumeId, setResumeId] = useState("");
  const [loadingResumes, setLoadingResumes] = useState(true);
  const [resumeError, setResumeError] = useState("");
  const [submitIssue, setSubmitIssue] = useState(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const state = useOpeningState(opening);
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
    setSubmitIssue(null);
    loadResumes(controller.signal);
    return () => controller.abort();
  }, [opening?.id, loadResumes]);

  const selectedResume = resumes.find((item) => item.id === resumeId) || null;
  const eligibilityStatus = opening?.eligibility?.status;
  const eligibilityReasons = opening?.eligibility?.reasons || [];

  async function handleSubmit(event) {
    event.preventDefault();
    if (!opening?.id || !selectedResume || uploadOpen || submittingRef.current || submitIssue) return;
    // The tab may have been asleep when the deadline timer fired.
    const current = openingState(opening);
    if (current.action !== "apply") {
      setSubmitIssue({ message: current.reason || "Refresh to check this opening." });
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    try {
      const res = await sendJson(`v1/student/openings/${opening.id}/apply`, "POST", {
        resumeId,
      });
      const application = res?.data?.application;
      if (application?.id) onApplied(application);
      else setSubmitIssue(applicationIssue());
    } catch (err) {
      setSubmitIssue(applicationIssue(err));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  function handleClose() {
    if (submittingRef.current) return;
    onClose(Boolean(submitIssue));
  }

  if (submitIssue || (!submitting && state.action !== "apply")) {
    return (
      <Dialog title={opening.title} close={handleClose}>
        <ErrorNotice>
          {submitIssue?.message || state.reason}
          {submitIssue?.href && (
            <Link className="ml-1 font-semibold underline" href={submitIssue.href}>
              {submitIssue.label}
            </Link>
          )}
        </ErrorNotice>
        <div className="mt-4 flex justify-end">
          <Action onClick={handleClose}>{submitIssue ? "Refresh opening" : "Close"}</Action>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={`Apply · ${opening?.title || "Opening"}`} close={handleClose}>
      <div className="space-y-4 text-sm text-slate-700">
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-slate-900">
              {opening?.company?.name || "Company"}
            </p>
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
            <strong className="font-semibold">Application requirements</strong>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {eligibilityReasons.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="space-y-4 border-t border-slate-100 pt-4">
          <p className="text-sm leading-relaxed">
            This application needs a saved PDF. Uploading here stores a copy for recruitment, even if you cancel later.
            Importing academics does not attach a file.
          </p>
          {loadingResumes ? (
            <div role="status" className="flex items-center gap-2">
              <Loader2 size={16} className="animate-spin" /> Checking attachments…
            </div>
          ) : resumeError ? (
            <ErrorNotice retry={() => loadResumes()}>{resumeError}</ErrorNotice>
          ) : (
            <>
              {resumes.length > 0 && (
                <button
                  type="button"
                  className="font-semibold text-indigo-700 hover:underline"
                  disabled={submitting}
                  aria-expanded={uploadOpen}
                  onClick={() => setUploadOpen(!uploadOpen)}
                >
                  {uploadOpen ? "Use a saved résumé" : "Upload an application PDF"}
                </button>
              )}
              {(uploadOpen || resumes.length === 0) && (
                <ResumeUploadPanel
                  hasExistingResumes={resumes.length > 0}
                  onUploaded={(saved) => {
                    setResumes((items) => [saved, ...items.filter((r) => r.id !== saved.id)]);
                    setResumeId(saved.id);
                    setUploadOpen(false);
                  }}
                />
              )}
            </>
          )}
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          {!uploadOpen && resumes.length > 0 && (
            <>
              <Field
                label="Résumé for this application"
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
                uploadOpen ||
                !selectedResume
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
