"use client";

import { useEffect, useId, useRef, useState } from "react";
import { RefreshCw, Save, X } from "lucide-react";
import { ErrorNotice } from "@/components/shared/request-states";
import {
  getChangedProfileKeys,
  orderProfileBranches,
  OTHER_BRANCH_VALUE,
  validateProfileForm,
} from "@/features/student/profile-utils";

const FIELD_ORDER = [
  "fullName",
  "phone",
  "secondaryEmail",
  "enrollmentNumber",
  "course",
  "branchId",
  "customBranch",
  "batchYear",
  "currentSemester",
];

function InputError({ id, message }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1 text-xs font-medium text-rose-700">
      {message}
    </p>
  );
}

export default function ProfileEditorDialog({
  open,
  initialSection = "contact",
  isCreate = false,
  initialEmail = "",
  baseline,
  branches = [],
  branchesLoading = false,
  branchesError = "",
  onRetryBranches,
  onCancel,
  onSave,
}) {
  const dialogRef = useRef(null);
  const inputRefs = useRef({});
  const headingId = useId();

  const [form, setForm] = useState({ ...baseline });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    if (!open) return;
    setForm({ ...baseline });
    setFieldErrors({});
    setFormError("");
    setSaving(false);

    const element = dialogRef.current;
    const trigger = document.activeElement;
    if (element && !element.open) {
      element.showModal();
    }

    const focusKey =
      initialSection === "education" ? "enrollmentNumber" : "fullName";
    requestAnimationFrame(() => {
      inputRefs.current[focusKey]?.focus();
    });

    return () => {
      if (element?.open) element.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, [open, baseline, initialSection]);

  if (!open) return null;

  const changedKeys = getChangedProfileKeys(form, baseline);
  const isOtherBranch = form.branchId === OTHER_BRANCH_VALUE;
  const noBranches =
    !branchesLoading && !branchesError && branches.length === 0;
  const disableSubmit =
    saving || (!isCreate && changedKeys.length === 0);

  function focusFirstError(errors) {
    for (const key of FIELD_ORDER) {
      if (errors[key] && inputRefs.current[key]) {
        inputRefs.current[key].focus();
        return;
      }
    }
  }

  function handleChange(key, value) {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "branchId" && value !== OTHER_BRANCH_VALUE) {
        next.customBranch = "";
      }
      return next;
    });

    if (fieldErrors[key] || (key === "branchId" && fieldErrors.customBranch)) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        if (key === "branchId") delete next.customBranch;
        return next;
      });
    }
    if (formError) setFormError("");
  }

  function handleCancel() {
    if (saving) return;
    onCancel();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;

    setFormError("");
    setFieldErrors({});

    if (!isCreate && changedKeys.length === 0) return;

    const validationErrors = validateProfileForm(form, isCreate, baseline);
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      setFormError("Please fix the highlighted fields before saving.");
      focusFirstError(validationErrors);
      return;
    }

    setSaving(true);
    try {
      const result = await onSave(form);
      if (result && !result.ok) {
        const nextFieldErrors = result.fieldErrors || {};
        setFieldErrors(nextFieldErrors);
        setFormError(
          result.message || "Unable to save your profile right now. Please retry."
        );
        if (Object.keys(nextFieldErrors).length > 0) {
          focusFirstError(nextFieldErrors);
        }
      }
    } catch {
      setFormError("Unable to save your profile right now. Please retry.");
    } finally {
      setSaving(false);
    }
  }

  const inputClass = (hasError) =>
    `mt-1.5 block min-h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-indigo-500 ${
      hasError ? "border-rose-400" : "border-slate-200"
    }`;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onCancel={(event) => {
        event.preventDefault();
        handleCancel();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) handleCancel();
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/45 sm:m-auto sm:h-auto sm:max-h-[90dvh] sm:w-[min(42rem,94vw)] sm:rounded-2xl"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
        <div>
          <h2 id={headingId} className="text-lg font-semibold text-slate-900">
            {isCreate ? "Add profile details" : "Edit profile details"}
          </h2>
          <p className="text-xs text-slate-500">
            Changes are only applied when you save. Cancel keeps your previous details.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCancel}
          disabled={saving}
          aria-label="Close dialog"
          className="grid size-10 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
        >
          <X size={20} />
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-6 px-4 py-5 sm:px-6 sm:py-6"
      >
        {formError && (
          <ErrorNotice dismiss={() => setFormError("")}>{formError}</ErrorNotice>
        )}

        {branchesError && (
          <ErrorNotice retry={onRetryBranches}>{branchesError}</ErrorNotice>
        )}

        {/* Contact Section */}
        <fieldset className="space-y-4">
          <legend className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            Contact
          </legend>

          <div>
            <label
              htmlFor="editor-primary-email"
              className="block text-sm font-medium text-slate-700"
            >
              Primary account email (read-only)
            </label>
            <input
              id="editor-primary-email"
              type="email"
              value={initialEmail}
              readOnly
              disabled
              className="mt-1.5 block min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="editor-fullName"
                className="block text-sm font-medium text-slate-700"
              >
                Full name <span className="text-rose-600">*</span>
              </label>
              <input
                ref={(el) => {
                  inputRefs.current.fullName = el;
                }}
                id="editor-fullName"
                name="fullName"
                type="text"
                autoComplete="name"
                placeholder="Enter your full name"
                value={form.fullName}
                onChange={(e) => handleChange("fullName", e.target.value)}
                aria-invalid={Boolean(fieldErrors.fullName)}
                aria-describedby={
                  fieldErrors.fullName ? "editor-fullName-error" : undefined
                }
                className={inputClass(Boolean(fieldErrors.fullName))}
              />
              <InputError
                id="editor-fullName-error"
                message={fieldErrors.fullName}
              />
            </div>

            <div>
              <label
                htmlFor="editor-phone"
                className="block text-sm font-medium text-slate-700"
              >
                Phone number <span className="text-rose-600">*</span>
              </label>
              <input
                ref={(el) => {
                  inputRefs.current.phone = el;
                }}
                id="editor-phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                placeholder="e.g. +91 98765 43210"
                value={form.phone}
                onChange={(e) => handleChange("phone", e.target.value)}
                aria-invalid={Boolean(fieldErrors.phone)}
                aria-describedby={
                  fieldErrors.phone ? "editor-phone-error" : undefined
                }
                className={inputClass(Boolean(fieldErrors.phone))}
              />
              <InputError id="editor-phone-error" message={fieldErrors.phone} />
            </div>
          </div>

          <div>
            <label
              htmlFor="editor-secondaryEmail"
              className="block text-sm font-medium text-slate-700"
            >
              Secondary email{" "}
              <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              ref={(el) => {
                inputRefs.current.secondaryEmail = el;
              }}
              id="editor-secondaryEmail"
              name="secondaryEmail"
              type="email"
              autoComplete="email"
              placeholder="e.g. personal@example.com"
              value={form.secondaryEmail}
              onChange={(e) => handleChange("secondaryEmail", e.target.value)}
              aria-invalid={Boolean(fieldErrors.secondaryEmail)}
              aria-describedby={
                fieldErrors.secondaryEmail
                  ? "editor-secondaryEmail-error"
                  : undefined
              }
              className={inputClass(Boolean(fieldErrors.secondaryEmail))}
            />
            <InputError
              id="editor-secondaryEmail-error"
              message={fieldErrors.secondaryEmail}
            />
          </div>
        </fieldset>

        {/* Education Section */}
        <fieldset className="space-y-4 border-t border-slate-100 pt-5">
          <legend className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            Education
          </legend>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="editor-enrollmentNumber"
                className="block text-sm font-medium text-slate-700"
              >
                Enrollment number <span className="text-rose-600">*</span>
              </label>
              <input
                ref={(el) => {
                  inputRefs.current.enrollmentNumber = el;
                }}
                id="editor-enrollmentNumber"
                name="enrollmentNumber"
                type="text"
                autoComplete="off"
                placeholder="e.g. 20234001"
                value={form.enrollmentNumber}
                onChange={(e) =>
                  handleChange("enrollmentNumber", e.target.value)
                }
                aria-invalid={Boolean(fieldErrors.enrollmentNumber)}
                aria-describedby={
                  fieldErrors.enrollmentNumber
                    ? "editor-enrollmentNumber-error"
                    : undefined
                }
                className={inputClass(Boolean(fieldErrors.enrollmentNumber))}
              />
              <InputError
                id="editor-enrollmentNumber-error"
                message={fieldErrors.enrollmentNumber}
              />
            </div>

            <div>
              <label
                htmlFor="editor-course"
                className="block text-sm font-medium text-slate-700"
              >
                Course{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                ref={(el) => {
                  inputRefs.current.course = el;
                }}
                id="editor-course"
                name="course"
                type="text"
                placeholder="e.g. B.Tech, M.Tech, MCA"
                value={form.course}
                onChange={(e) => handleChange("course", e.target.value)}
                aria-invalid={Boolean(fieldErrors.course)}
                aria-describedby={
                  fieldErrors.course ? "editor-course-error" : undefined
                }
                className={inputClass(Boolean(fieldErrors.course))}
              />
              <InputError
                id="editor-course-error"
                message={fieldErrors.course}
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="editor-branchId"
                className="block text-sm font-medium text-slate-700"
              >
                Branch <span className="text-rose-600">*</span>
              </label>
              <select
                ref={(el) => {
                  inputRefs.current.branchId = el;
                }}
                id="editor-branchId"
                name="branchId"
                value={form.branchId}
                disabled={branchesLoading}
                onChange={(e) => handleChange("branchId", e.target.value)}
                aria-invalid={Boolean(fieldErrors.branchId)}
                aria-describedby={
                  fieldErrors.branchId ? "editor-branchId-error" : undefined
                }
                className={`${inputClass(Boolean(fieldErrors.branchId))} disabled:bg-slate-50 disabled:text-slate-400`}
              >
                <option value="">
                  {branchesLoading ? "Loading branches..." : "Select branch"}
                </option>
                {orderProfileBranches(branches).map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name} ({branch.code})
                  </option>
                ))}
                <option value={OTHER_BRANCH_VALUE}>
                  Other / Miscellaneous
                </option>
              </select>
              {noBranches && (
                <p className="mt-1 text-xs text-amber-800">
                  No active catalogue branches loaded yet. Select Other / Miscellaneous or contact your admin.
                </p>
              )}
              <InputError
                id="editor-branchId-error"
                message={fieldErrors.branchId}
              />
            </div>

            {isOtherBranch && (
              <div className="sm:col-span-2">
                <label
                  htmlFor="editor-customBranch"
                  className="block text-sm font-medium text-slate-700"
                >
                  Custom branch name <span className="text-rose-600">*</span>
                </label>
                <input
                  ref={(el) => {
                    inputRefs.current.customBranch = el;
                  }}
                  id="editor-customBranch"
                  name="customBranch"
                  type="text"
                  placeholder="Enter your branch or specialization"
                  value={form.customBranch}
                  onChange={(e) => handleChange("customBranch", e.target.value)}
                  aria-invalid={Boolean(fieldErrors.customBranch)}
                  aria-describedby={
                    fieldErrors.customBranch
                      ? "editor-customBranch-error"
                      : undefined
                  }
                  className={inputClass(Boolean(fieldErrors.customBranch))}
                />
                <p className="mt-1 text-xs text-slate-500">
                  Saved on your profile preview until the backend branch contract supports custom branches.
                </p>
                <InputError
                  id="editor-customBranch-error"
                  message={fieldErrors.customBranch}
                />
              </div>
            )}

            <div>
              <label
                htmlFor="editor-batchYear"
                className="block text-sm font-medium text-slate-700"
              >
                Batch year <span className="text-rose-600">*</span>
              </label>
              <input
                ref={(el) => {
                  inputRefs.current.batchYear = el;
                }}
                id="editor-batchYear"
                name="batchYear"
                type="number"
                inputMode="numeric"
                min={2020}
                max={2035}
                step={1}
                placeholder="e.g. 2027"
                value={form.batchYear}
                onChange={(e) => handleChange("batchYear", e.target.value)}
                aria-invalid={Boolean(fieldErrors.batchYear)}
                aria-describedby={
                  fieldErrors.batchYear ? "editor-batchYear-error" : undefined
                }
                className={inputClass(Boolean(fieldErrors.batchYear))}
              />
              <InputError
                id="editor-batchYear-error"
                message={fieldErrors.batchYear}
              />
            </div>

            <div>
              <label
                htmlFor="editor-currentSemester"
                className="block text-sm font-medium text-slate-700"
              >
                Current semester <span className="text-rose-600">*</span>
              </label>
              <input
                ref={(el) => {
                  inputRefs.current.currentSemester = el;
                }}
                id="editor-currentSemester"
                name="currentSemester"
                type="number"
                inputMode="numeric"
                min={1}
                max={10}
                step={1}
                placeholder="1–10"
                value={form.currentSemester}
                onChange={(e) =>
                  handleChange("currentSemester", e.target.value)
                }
                aria-invalid={Boolean(fieldErrors.currentSemester)}
                aria-describedby={
                  fieldErrors.currentSemester
                    ? "editor-currentSemester-error"
                    : undefined
                }
                className={inputClass(Boolean(fieldErrors.currentSemester))}
              />
              <InputError
                id="editor-currentSemester-error"
                message={fieldErrors.currentSemester}
              />
            </div>
          </div>
        </fieldset>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-end sm:gap-3">
          <button
            type="button"
            onClick={handleCancel}
            disabled={saving}
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={disableSubmit}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <>
                <RefreshCw size={15} className="animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save size={15} />
                {isCreate ? "Create profile" : "Save changes"}
              </>
            )}
          </button>
        </div>
      </form>
    </dialog>
  );
}
