"use client";

import { useRef, useState } from "react";
import { AlertTriangle, FileSearch, RefreshCw, Save, X } from "lucide-react";
import { ApiError, sendJson } from "@/lib/api-client";
import { ErrorNotice } from "@/components/shared/request-states";
import {
  academicToForm,
  buildAcademicPayload,
  GRADE_SCALE_OPTIONS,
  QUALIFICATION_OPTIONS,
  validateAcademicForm,
} from "@/features/student/academics-utils";

import { reviewAcademicDraft } from "@/features/student/resume-extraction";

const FIELD_ORDER = [
  "qualification",
  "institution",
  "boardOrUniversity",
  "passingYear",
  "gradeScale",
  "percentageOrCgpa",
  "backlogs",
];

function SourceBadge({ source }) {
  if (source === "saved") return <span className="text-xs text-slate-500">On file</span>;
  if (source === "pdf") {
    return (
      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
        From PDF
      </span>
    );
  }
  if (source === "edited") {
    return (
      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
        Reviewed
      </span>
    );
  }
  return (
    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
      Manual entry
    </span>
  );
}

function FieldError({ id, message }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1 text-xs font-medium text-rose-700">
      {message}
    </p>
  );
}

export default function ExtractionReviewPanel({
  draft,
  record,
  onCancel,
  onSaved,
}) {
  const [baseline] = useState(() => academicToForm(record));
  const [initial] = useState(() => reviewAcademicDraft(draft, record));
  const [form, setForm] = useState(initial.fields);
  const [sources, setSources] = useState(initial.sources);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const inputRefs = useRef({});

  const warnings = Array.isArray(draft?.warnings) ? draft.warnings : [];
  const extractedCount = Number(draft?.extractedCount) || 0;

  function focusFirstError(errors) {
    for (const key of FIELD_ORDER) {
      if (errors[key] && inputRefs.current[key]) {
        inputRefs.current[key].focus();
        return;
      }
    }
  }

  function handleChange(key, value) {
    const nextForm = { ...form, [key]: value };
    setForm(nextForm);
    setSources((prev) => ({
      ...prev,
      [key]: "edited",
    }));

    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      if (key === "gradeScale" || key === "percentageOrCgpa") {
        delete next.percentageOrCgpa;
        const scoreRaw = (nextForm.percentageOrCgpa ?? "").trim();
        const scale = (nextForm.gradeScale ?? "").trim();
        if (scoreRaw !== "" && scale !== "") {
          const score = Number(scoreRaw);
          if (Number.isFinite(score) && scale === "CGPA_10" && (score < 0 || score > 10)) {
            next.percentageOrCgpa = "Score must be between 0 and 10 when grade scale is CGPA.";
          } else if (Number.isFinite(score) && scale === "PERCENT_100" && (score < 0 || score > 100)) {
            next.percentageOrCgpa = "Score must be between 0 and 100 when grade scale is Percentage.";
          }
        }
      }
      return next;
    });

    if (formError) setFormError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;

    setFormError("");
    setFieldErrors({});

    const validationErrors = validateAcademicForm(form, true, baseline);
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      setFormError("Please review and fix the highlighted fields before saving.");
      focusFirstError(validationErrors);
      return;
    }

    const payload = buildAcademicPayload(form, baseline, !record);
    if (!Object.keys(payload).length) {
      setFormError("Your academic record already matches these details.");
      return;
    }

    setSaving(true);
    try {
      const response = record
        ? await sendJson(`v1/student/academics/${record.id}`, "PATCH", payload)
        : await sendJson("v1/student/academics", "POST", payload);
      const savedRecord = response?.data?.academic;
      if (!savedRecord?.id) throw new Error("Missing academic record");
      onSaved(savedRecord, !record);
    } catch (error) {
      if (error instanceof ApiError) {
        const nextFieldErrors = { ...error.fields };
        const formMessage = nextFieldErrors._form;
        delete nextFieldErrors._form;
        setFieldErrors(nextFieldErrors);
        setFormError(formMessage || error.message);
        if (Object.keys(nextFieldErrors).length > 0) {
          focusFirstError(nextFieldErrors);
        }
      } else {
        setFormError("Unable to save the confirmed academic record. Please retry.");
      }
    } finally {
      setSaving(false);
    }
  }

  const inputClass = (hasError) =>
    `mt-1.5 block min-h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-indigo-500 ${
      hasError ? "border-rose-400" : "border-slate-200"
    }`;

  return (
    <section
      aria-label="Review extracted academic details"
      className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600">
            <FileSearch size={18} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {record ? "Review changes to your record" : "Review your academic details"}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {extractedCount} fields found. Check the details below before saving.
              {record
                ? ` Updating ${record.institution} (${record.passingYear}).`
                : " Saving will add a new qualification."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          aria-label="Discard draft"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <X size={14} aria-hidden="true" />
          Discard draft
        </button>
      </div>

      {warnings.length > 0 && (
        <div
          role="status"
          className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
          <ul className="space-y-1">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
        {formError && (
          <ErrorNotice dismiss={() => setFormError("")}>{formError}</ErrorNotice>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="draft-qualification"
              className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-slate-700"
            >
              <span>
                Qualification <span className="text-rose-600">*</span>
              </span>
              <SourceBadge source={sources.qualification} />
            </label>
            <select
              ref={(el) => {
                inputRefs.current.qualification = el;
              }}
              id="draft-qualification"
              value={form.qualification}
              onChange={(e) => handleChange("qualification", e.target.value)}
              aria-invalid={Boolean(fieldErrors.qualification)}
              className={inputClass(Boolean(fieldErrors.qualification))}
            >
              <option value="">Select qualification</option>
              {QUALIFICATION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <FieldError id="draft-qualification-error" message={fieldErrors.qualification} />
          </div>

          <div>
            <label
              htmlFor="draft-passingYear"
              className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-slate-700"
            >
              <span>
                Passing year <span className="text-rose-600">*</span>
              </span>
              <SourceBadge source={sources.passingYear} />
            </label>
            <input
              ref={(el) => {
                inputRefs.current.passingYear = el;
              }}
              id="draft-passingYear"
              type="number"
              inputMode="numeric"
              min={2000}
              max={2035}
              step={1}
              placeholder="e.g. 2027"
              value={form.passingYear}
              onChange={(e) => handleChange("passingYear", e.target.value)}
              aria-invalid={Boolean(fieldErrors.passingYear)}
              className={inputClass(Boolean(fieldErrors.passingYear))}
            />
            <FieldError id="draft-passingYear-error" message={fieldErrors.passingYear} />
          </div>

          <div>
            <label
              htmlFor="draft-institution"
              className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-slate-700"
            >
              <span>
                Institution <span className="text-rose-600">*</span>
              </span>
              <SourceBadge source={sources.institution} />
            </label>
            <input
              ref={(el) => {
                inputRefs.current.institution = el;
              }}
              id="draft-institution"
              type="text"
              placeholder="e.g. MNNIT Allahabad"
              value={form.institution}
              onChange={(e) => handleChange("institution", e.target.value)}
              aria-invalid={Boolean(fieldErrors.institution)}
              className={inputClass(Boolean(fieldErrors.institution))}
            />
            <FieldError id="draft-institution-error" message={fieldErrors.institution} />
          </div>

          <div>
            <label
              htmlFor="draft-boardOrUniversity"
              className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-slate-700"
            >
              <span>
                Board / University <span className="text-rose-600">*</span>
              </span>
              <SourceBadge source={sources.boardOrUniversity} />
            </label>
            <input
              ref={(el) => {
                inputRefs.current.boardOrUniversity = el;
              }}
              id="draft-boardOrUniversity"
              type="text"
              placeholder="e.g. MNNIT Allahabad / CBSE"
              value={form.boardOrUniversity}
              onChange={(e) => handleChange("boardOrUniversity", e.target.value)}
              aria-invalid={Boolean(fieldErrors.boardOrUniversity)}
              className={inputClass(Boolean(fieldErrors.boardOrUniversity))}
            />
            <FieldError
              id="draft-boardOrUniversity-error"
              message={fieldErrors.boardOrUniversity}
            />
          </div>

          <div>
            <label
              htmlFor="draft-gradeScale"
              className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-slate-700"
            >
              <span>
                Grade scale <span className="text-rose-600">*</span>
              </span>
              <SourceBadge source={sources.gradeScale} />
            </label>
            <select
              ref={(el) => {
                inputRefs.current.gradeScale = el;
              }}
              id="draft-gradeScale"
              value={form.gradeScale}
              onChange={(e) => handleChange("gradeScale", e.target.value)}
              aria-invalid={Boolean(fieldErrors.gradeScale)}
              className={inputClass(Boolean(fieldErrors.gradeScale))}
            >
              <option value="">Select grade scale</option>
              {GRADE_SCALE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <FieldError id="draft-gradeScale-error" message={fieldErrors.gradeScale} />
          </div>

          <div>
            <label
              htmlFor="draft-percentageOrCgpa"
              className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-slate-700"
            >
              <span>
                Score (CGPA / %) <span className="text-rose-600">*</span>
              </span>
              <SourceBadge source={sources.percentageOrCgpa} />
            </label>
            <input
              ref={(el) => {
                inputRefs.current.percentageOrCgpa = el;
              }}
              id="draft-percentageOrCgpa"
              type="number"
              inputMode="decimal"
              step="0.01"
              placeholder={form.gradeScale === "PERCENT_100" ? "e.g. 92.5" : "e.g. 8.65"}
              value={form.percentageOrCgpa}
              onChange={(e) => handleChange("percentageOrCgpa", e.target.value)}
              aria-invalid={Boolean(fieldErrors.percentageOrCgpa)}
              className={inputClass(Boolean(fieldErrors.percentageOrCgpa))}
            />
            <FieldError
              id="draft-percentageOrCgpa-error"
              message={fieldErrors.percentageOrCgpa}
            />
          </div>

          <div>
            <label
              htmlFor="draft-backlogs"
              className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-slate-700"
            >
              <span>
                Active backlogs <span className="text-rose-600">*</span>
              </span>
              <SourceBadge source={sources.backlogs} />
            </label>
            <input
              ref={(el) => {
                inputRefs.current.backlogs = el;
              }}
              id="draft-backlogs"
              type="number"
              inputMode="numeric"
              min={0}
              max={50}
              step={1}
              placeholder="e.g. 0"
              value={form.backlogs}
              onChange={(e) => handleChange("backlogs", e.target.value)}
              aria-invalid={Boolean(fieldErrors.backlogs)}
              className={inputClass(Boolean(fieldErrors.backlogs))}
            />
            <FieldError id="draft-backlogs-error" message={fieldErrors.backlogs} />
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-end sm:gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <>
                <RefreshCw size={15} className="animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save size={15} />
                {record ? "Save changes" : "Save academic record"}
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
