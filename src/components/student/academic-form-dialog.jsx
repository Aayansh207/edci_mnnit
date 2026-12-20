"use client";

import { useRef, useState } from "react";
import { RefreshCw, Save } from "lucide-react";
import { ApiError, sendJson } from "@/lib/api-client";
import { Dialog } from "@/components/shared/recruitment-ui";
import { ErrorNotice } from "@/components/shared/request-states";
import {
  academicToForm,
  buildAcademicPayload,
  EMPTY_ACADEMIC_FORM,
  getChangedAcademicKeys,
  GRADE_SCALE_OPTIONS,
  QUALIFICATION_OPTIONS,
  validateAcademicForm,
} from "@/features/student/academics-utils";

const FIELD_ORDER = [
  "qualification",
  "institution",
  "boardOrUniversity",
  "passingYear",
  "gradeScale",
  "percentageOrCgpa",
  "backlogs",
];

function FieldError({ id, message }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1 text-xs font-medium text-rose-700">
      {message}
    </p>
  );
}

export default function AcademicFormDialog({ record, onClose, onSaved }) {
  const isCreate = !record;
  const initialForm = isCreate
    ? { ...EMPTY_ACADEMIC_FORM }
    : academicToForm(record);

  const [form, setForm] = useState(initialForm);
  const [baseline] = useState(initialForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  const inputRefs = useRef({});

  const changedKeys = getChangedAcademicKeys(form, baseline);
  const disableSubmit = saving || (!isCreate && changedKeys.length === 0);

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

    if (!isCreate && changedKeys.length === 0) return;

    const validationErrors = validateAcademicForm(form, isCreate, baseline);
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      setFormError("Please fix the highlighted fields before saving.");
      focusFirstError(validationErrors);
      return;
    }

    const payload = buildAcademicPayload(form, baseline, isCreate);
    if (Object.keys(payload).length === 0) return;

    setSaving(true);
    try {
      const response = isCreate
        ? await sendJson("v1/student/academics", "POST", payload)
        : await sendJson(
          `v1/student/academics/${record.id}`,
          "PATCH",
          payload
        );

      const savedRecord = response?.data?.academic;
      onSaved(savedRecord, isCreate);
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
        setFormError("Unable to save academic record. Please retry.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      title={isCreate ? "Add academic record" : "Edit academic record"}
      close={saving ? () => { } : onClose}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError && (
          <ErrorNotice dismiss={() => setFormError("")}>
            {formError}
          </ErrorNotice>
        )}

        <div>
          <label
            htmlFor="acad-qualification"
            className="block text-sm font-medium text-slate-700"
          >
            Qualification <span className="text-rose-600">*</span>
          </label>
          <select
            ref={(el) => {
              inputRefs.current.qualification = el;
            }}
            id="acad-qualification"
            value={form.qualification}
            onChange={(e) => handleChange("qualification", e.target.value)}
            aria-invalid={Boolean(fieldErrors.qualification)}
            className={`mt-1.5 block min-h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-indigo-500 ${fieldErrors.qualification ? "border-rose-400" : "border-slate-200"
              }`}
          >
            <option value="">Select qualification</option>
            {QUALIFICATION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <FieldError
            id="acad-qualification-error"
            message={fieldErrors.qualification}
          />
        </div>

        <div>
          <label
            htmlFor="acad-institution"
            className="block text-sm font-medium text-slate-700"
          >
            Institution <span className="text-rose-600">*</span>
          </label>
          <input
            ref={(el) => {
              inputRefs.current.institution = el;
            }}
            id="acad-institution"
            type="text"
            placeholder="e.g. MNNIT Allahabad"
            value={form.institution}
            onChange={(e) => handleChange("institution", e.target.value)}
            aria-invalid={Boolean(fieldErrors.institution)}
            className={`mt-1.5 block min-h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-indigo-500 ${fieldErrors.institution ? "border-rose-400" : "border-slate-200"
              }`}
          />
          <FieldError
            id="acad-institution-error"
            message={fieldErrors.institution}
          />
        </div>

        <div>
          <label
            htmlFor="acad-board"
            className="block text-sm font-medium text-slate-700"
          >
            Board or university <span className="text-rose-600">*</span>
          </label>
          <input
            ref={(el) => {
              inputRefs.current.boardOrUniversity = el;
            }}
            id="acad-board"
            type="text"
            required
            maxLength={200}
            aria-describedby={fieldErrors.boardOrUniversity ? "acad-board-error" : undefined}
            placeholder="e.g. CBSE or MNNIT Allahabad"
            value={form.boardOrUniversity}
            onChange={(e) => handleChange("boardOrUniversity", e.target.value)}
            aria-invalid={Boolean(fieldErrors.boardOrUniversity)}
            className={`mt-1.5 block min-h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-indigo-500 ${fieldErrors.boardOrUniversity ? "border-rose-400" : "border-slate-200"
              }`}
          />
          <FieldError
            id="acad-board-error"
            message={fieldErrors.boardOrUniversity}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="acad-year"
              className="block text-sm font-medium text-slate-700"
            >
              Passing year <span className="text-rose-600">*</span>
            </label>
            <input
              ref={(el) => {
                inputRefs.current.passingYear = el;
              }}
              id="acad-year"
              type="number"
              inputMode="numeric"
              min={2000}
              max={2035}
              step={1}
              placeholder="e.g. 2027"
              value={form.passingYear}
              onChange={(e) => handleChange("passingYear", e.target.value)}
              aria-invalid={Boolean(fieldErrors.passingYear)}
              className={`mt-1.5 block min-h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-indigo-500 ${fieldErrors.passingYear ? "border-rose-400" : "border-slate-200"
                }`}
            />
            <FieldError
              id="acad-year-error"
              message={fieldErrors.passingYear}
            />
          </div>

          <div>
            <label
              htmlFor="acad-backlogs"
              className="block text-sm font-medium text-slate-700"
            >
              Backlogs <span className="text-rose-600">*</span>
            </label>
            <input
              ref={(el) => {
                inputRefs.current.backlogs = el;
              }}
              id="acad-backlogs"
              type="number"
              inputMode="numeric"
              min={0}
              max={50}
              step={1}
              placeholder="0–50"
              value={form.backlogs}
              onChange={(e) => handleChange("backlogs", e.target.value)}
              aria-invalid={Boolean(fieldErrors.backlogs)}
              className={`mt-1.5 block min-h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-indigo-500 ${fieldErrors.backlogs ? "border-rose-400" : "border-slate-200"
                }`}
            />
            <FieldError
              id="acad-backlogs-error"
              message={fieldErrors.backlogs}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="acad-scale"
              className="block text-sm font-medium text-slate-700"
            >
              Grade scale <span className="text-rose-600">*</span>
            </label>
            <select
              ref={(el) => {
                inputRefs.current.gradeScale = el;
              }}
              id="acad-scale"
              value={form.gradeScale}
              onChange={(e) => handleChange("gradeScale", e.target.value)}
              aria-invalid={Boolean(fieldErrors.gradeScale)}
              className={`mt-1.5 block min-h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-indigo-500 ${fieldErrors.gradeScale ? "border-rose-400" : "border-slate-200"
                }`}
            >
              <option value="">Select scale</option>
              {GRADE_SCALE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <FieldError
              id="acad-scale-error"
              message={fieldErrors.gradeScale}
            />
          </div>

          <div>
            <label
              htmlFor="acad-score"
              className="block text-sm font-medium text-slate-700"
            >
              Score <span className="text-rose-600">*</span>
            </label>
            <input
              ref={(el) => {
                inputRefs.current.percentageOrCgpa = el;
              }}
              id="acad-score"
              type="number"
              inputMode="decimal"
              step="any"
              min={0}
              max={form.gradeScale === "CGPA_10" ? 10 : 100}
              placeholder={
                form.gradeScale === "CGPA_10"
                  ? "0–10"
                  : form.gradeScale === "PERCENT_100"
                    ? "0–100"
                    : "Enter score"
              }
              value={form.percentageOrCgpa}
              onChange={(e) => handleChange("percentageOrCgpa", e.target.value)}
              aria-invalid={Boolean(fieldErrors.percentageOrCgpa)}
              className={`mt-1.5 block min-h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-indigo-500 ${fieldErrors.percentageOrCgpa
                ? "border-rose-400"
                : "border-slate-200"
                }`}
            />
            <FieldError
              id="acad-score-error"
              message={fieldErrors.percentageOrCgpa}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="inline-flex min-h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={disableSubmit}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <>
                <RefreshCw size={15} className="animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save size={15} />
                {isCreate ? "Add record" : "Save changes"}
              </>
            )}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
