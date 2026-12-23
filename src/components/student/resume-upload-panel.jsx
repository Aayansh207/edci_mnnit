"use client";

import { useRef, useState } from "react";
import {
  CheckCircle2,
  FileSearch,
  FileUp,
  RefreshCw,
  Upload,
} from "lucide-react";
import { ApiError, sendJson } from "@/lib/api-client";
import { ErrorNotice } from "@/components/shared/request-states";
import {
  formatFileSize,
  validateResumeSelection,
} from "@/features/student/resumes-utils";

const STAGE_LABELS = {
  selecting: "Select a PDF résumé (max 1 MB).",
  uploading: "Uploading PDF securely...",
  finalizing: "Verifying PDF and finalizing résumé...",
  success: "Résumé uploaded and ready for applications.",
  error: "Upload did not finish. Review the message below.",
};

export default function ResumeUploadPanel({
  onUploaded,
  hasExistingResumes,
  onExtractDraft,
  extracting = false,
}) {
  const [title, setTitle] = useState("");
  const [file, setFile] = useState(null);
  const [makeDefault, setMakeDefault] = useState(!hasExistingResumes);

  // stages: "selecting" | "uploading" | "finalizing" | "success" | "error"
  const [stage, setStage] = useState("selecting");
  const [errorMessage, setErrorMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  // Held in memory only so a failed/lost /complete call can be retried cleanly
  // without reserving another resume version.
  const [pendingUpload, setPendingUpload] = useState(null);
  const fileInputRef = useRef(null);

  const isBusy = stage === "uploading" || stage === "finalizing";

  function resetForm() {
    setTitle("");
    setFile(null);
    setFieldErrors({});
    setErrorMessage("");
    setPendingUpload(null);
    setStage("selecting");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleFileChange(event) {
    const selected = event.target.files?.[0] ?? null;
    setPendingUpload(null);
    setErrorMessage("");
    setStage("selecting");

    if (!selected) {
      setFile(null);
      return;
    }

    const suggested = selected.name.replace(/\.pdf$/i, "").slice(0, 100);
    const nextTitle = title.trim() || (suggested.length >= 2 ? suggested : "Résumé");
    const fileErrors = validateResumeSelection({ title: nextTitle, file: selected });

    if (fileErrors.file) {
      setFile(null);
      setFieldErrors((prev) => ({ ...prev, file: fileErrors.file }));
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setFile(selected);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.file;
      return next;
    });
    if (!title.trim() && suggested.length >= 2) {
      setTitle(suggested);
    }
  }

  async function finalizeReservation(resumeId, isDefaultFlag) {
    setStage("finalizing");
    setErrorMessage("");

    const completeRes = await sendJson(
      `v1/student/resumes/${resumeId}/complete`,
      "POST",
      isDefaultFlag ? { isDefault: true } : {}
    );

    const finalized = completeRes?.data?.resume;
    if (!finalized || finalized.status !== "READY") {
      throw new ApiError(
        "The resume is not ready yet. Click Retry finalize or refresh the list.",
        409
      );
    }

    setPendingUpload(null);
    setStage("success");
    setTitle("");
    setFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    onUploaded(finalized);
  }

  async function handleRetryFinalize() {
    if (!pendingUpload || isBusy) return;
    try {
      await finalizeReservation(
        pendingUpload.resumeId,
        pendingUpload.isDefault
      );
    } catch (error) {
      setStage("error");
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "Could not finalize your uploaded PDF. Please retry or refresh the list."
      );
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isBusy) return;

    setErrorMessage("");
    setFieldErrors({});

    const validationErrors = validateResumeSelection({ title, file });
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      setStage("error");
      return;
    }

    const trimmedTitle = title.trim();
    const desiredDefault = Boolean(makeDefault);

    try {
      // Step 1: Reserve upload slot
      setStage("uploading");
      const reserveRes = await sendJson("v1/student/resumes", "POST", {
        title: trimmedTitle,
        originalName: file.name.trim(),
        mimeType: "application/pdf",
        sizeBytes: file.size,
        isDefault: desiredDefault,
      });

      const reservedId = reserveRes?.data?.resume?.id;
      const uploadSpec = reserveRes?.data?.upload;

      if (!reservedId || !uploadSpec?.url || !uploadSpec?.method) {
        throw new ApiError(
          "Server did not return a valid upload target. Please retry.",
          502
        );
      }

      // Step 2: PUT raw File directly to upload.url (expect 204)
      const uploadResponse = await fetch(uploadSpec.url, {
        method: uploadSpec.method,
        headers: uploadSpec.headers ?? { "Content-Type": "application/pdf" },
        body: file,
        credentials: "same-origin",
      });

      if (uploadResponse.status !== 204 && !uploadResponse.ok) {
        let serverMessage =
          "File upload failed. Ensure the file is a readable, unencrypted PDF under 1 MB.";
        try {
          const text = await uploadResponse.text();
          const parsed = text ? JSON.parse(text) : null;
          if (parsed?.error?.message) {
            serverMessage = parsed.error.message;
          }
        } catch {
          // Keep friendly default message
        }
        throw new ApiError(serverMessage, uploadResponse.status);
      }

      // Remember reservation in memory so finalize can be retried safely
      setPendingUpload({ resumeId: reservedId, isDefault: desiredDefault });

      // Step 3: Finalize and confirm READY
      await finalizeReservation(reservedId, desiredDefault);
    } catch (error) {
      setStage("error");
      if (error instanceof ApiError) {
        const nextFields = { ...error.fields };
        const formMsg = nextFields._form;
        delete nextFields._form;
        if (Object.keys(nextFields).length > 0) {
          setFieldErrors(nextFields);
        }
        setErrorMessage(formMsg || error.message);
      } else {
        setErrorMessage(
          "Network error during upload. Check your connection and try again."
        );
      }
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {hasExistingResumes ? "Update résumé" : "Add résumé"}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            PDF only (application/pdf), unencrypted, readable, maximum 1 MB.
          </p>
        </div>

        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
          {stage === "selecting" && "Ready"}
          {stage === "uploading" && "Uploading (1/2)"}
          {stage === "finalizing" && "Finalizing (2/2)"}
          {stage === "success" && "Uploaded"}
          {stage === "error" && "Attention needed"}
        </span>
      </div>

      {/* Stage Status Bar */}
      {(stage === "uploading" ||
        stage === "finalizing" ||
        stage === "success") && (
        <div
          role="status"
          className={`mt-4 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm ${
            stage === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-indigo-200 bg-indigo-50 text-indigo-900"
          }`}
        >
          {stage === "success" ? (
            <CheckCircle2 size={17} className="shrink-0" aria-hidden="true" />
          ) : (
            <RefreshCw
              size={17}
              className="shrink-0 animate-spin"
              aria-hidden="true"
            />
          )}
          <span>{STAGE_LABELS[stage]}</span>
        </div>
      )}

      {stage === "error" && errorMessage && (
        <div className="mt-4 space-y-3">
          <ErrorNotice
            dismiss={() => {
              setErrorMessage("");
              setStage("selecting");
            }}
          >
            {errorMessage}
          </ErrorNotice>

          {pendingUpload && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleRetryFinalize}
                disabled={isBusy}
                className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <RefreshCw size={13} aria-hidden="true" />
                Retry finalize
              </button>
              <span className="text-xs text-slate-500">
                Your PDF already uploaded — retry finalizing without creating a
                duplicate version.
              </span>
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="resume-title"
              className="block text-sm font-medium text-slate-700"
            >
              resume title <span className="text-rose-600">*</span>
            </label>
            <input
              id="resume-title"
              type="text"
              maxLength={100}
              disabled={isBusy}
              placeholder="e.g. SDE Internship CV"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (fieldErrors.title) {
                  setFieldErrors((prev) => {
                    const next = { ...prev };
                    delete next.title;
                    return next;
                  });
                }
              }}
              aria-invalid={Boolean(fieldErrors.title)}
              className={`mt-1.5 block min-h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-indigo-500 disabled:bg-slate-50 ${
                fieldErrors.title ? "border-rose-400" : "border-slate-200"
              }`}
            />
            {fieldErrors.title && (
              <p
                role="alert"
                className="mt-1 text-xs font-medium text-rose-700"
              >
                {fieldErrors.title}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="resume-file"
              className="block text-sm font-medium text-slate-700"
            >
              PDF file <span className="text-rose-600">*</span>
            </label>
            <label
              htmlFor="resume-file"
              className={`mt-1.5 flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg border border-dashed px-3 py-2 text-sm transition ${
                fieldErrors.file
                  ? "border-rose-400 bg-rose-50/40 text-rose-800"
                  : "border-slate-300 bg-slate-50 text-slate-700 hover:border-indigo-400"
              } ${isBusy ? "pointer-events-none opacity-60" : ""}`}
            >
              <FileUp size={16} className="shrink-0 text-indigo-600" />
              <span className="truncate">
                {file
                  ? `${file.name} (${formatFileSize(file.size)})`
                  : "Choose PDF file (max 1 MB)"}
              </span>
              <input
                ref={fileInputRef}
                id="resume-file"
                type="file"
                accept=".pdf,application/pdf"
                disabled={isBusy}
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
            {fieldErrors.file && (
              <p
                role="alert"
                className="mt-1 text-xs font-medium text-rose-700"
              >
                {fieldErrors.file}
              </p>
            )}
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={makeDefault}
            disabled={isBusy}
            onChange={(e) => setMakeDefault(e.target.checked)}
            className="size-4 accent-indigo-600"
          />
          Set as my default resume after upload
        </label>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
          {(title || file || stage === "error") && !isBusy && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex min-h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Clear
            </button>
          )}

          {typeof onExtractDraft === "function" && (
            <button
              type="button"
              onClick={() => onExtractDraft(file)}
              disabled={isBusy || extracting || !file}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-4 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {extracting ? (
                <>
                  <RefreshCw size={15} className="animate-spin" />
                  Reading PDF...
                </>
              ) : (
                <>
                  <FileSearch size={15} aria-hidden="true" />
                  Extract academic draft
                </>
              )}
            </button>
          )}

          <button
            type="submit"
            disabled={isBusy || extracting || !file}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isBusy ? (
              <>
                <RefreshCw size={15} className="animate-spin" />
                {stage === "uploading" ? "Uploading..." : "Finalizing..."}
              </>
            ) : (
              <>
                <Upload size={15} />
                {hasExistingResumes ? "Update résumé" : "Add résumé"}
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
