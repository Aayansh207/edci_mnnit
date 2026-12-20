"use client";

import { useEffect, useRef, useState } from "react";
import { Action, Field } from "@/components/shared/recruitment-ui";
import { ErrorNotice } from "@/components/shared/request-states";
import { normalizeFieldErrors } from "@/lib/api-client";
import { changedFields, profileLabels, studentCorrection } from "./student-directory";
import { correctAdminStudent } from "./admin-api-service";
import { useAdmin } from "./workspace";

export function StudentCorrection({ student, options, close, reload }) {
  const { preview, save, saving, setSaving, notify, role, permissions } = useAdmin();
  const [draft, setDraft] = useState(() => ({
    ...Object.fromEntries(Object.keys(profileLabels).map((name) => [name, student[name] ?? ""])),
    reason: "",
  }));
  const [errors, setErrors] = useState({});
  const form = useRef(null);
  const busy = useRef(false);
  const changes = Object.entries(changedFields(student, draft));
  const branches = options.some(({ value }) => value === student.branchId)
    ? options
    : [{ value: student.branchId, label: student.branch.name }, ...options];

  useEffect(() => {
    form.current.elements.namedItem("fullName").focus();
  }, []);
  useEffect(() => {
    if (!Object.keys(errors).length || saving) return;
    const invalid = form.current.querySelector('[aria-invalid="true"]');
    (invalid ?? form.current.querySelector("[data-form-error]"))?.focus();
  }, [errors, saving]);

  function field(name, props = {}) {
    return (
      <div className="min-w-0">
        <Field
          label={profileLabels[name] ?? "Reason for correction"}
          name={name}
          required
          {...props}
          value={draft[name]}
          onChange={(event) => {
            setDraft({ ...draft, [name]: event.target.value });
            setErrors({});
          }}
          aria-invalid={Boolean(errors[name])}
          aria-describedby={errors[name] ? name + "-error" : undefined}
        />
        {errors[name] && (
          <p id={name + "-error"} className="mt-1 text-sm text-rose-700">
            {errors[name]}
          </p>
        )}
      </div>
    );
  }
  function display(key, value) {
    if (key === "branchId") return branches.find((option) => option.value === value)?.label;
    return value || "—";
  }
  async function submit(event) {
    event.preventDefault();
    if (!permissions.correctStudents || busy.current || saving || !changes.length) return;
    const parsed = studentCorrection(student, draft);
    if (!parsed.success) {
      setErrors(normalizeFieldErrors(parsed.error.issues));
      return;
    }
    busy.current = true;
    const message = "Student profile corrected.";
    try {
      if (preview) {
        const result = await save(
          { type: "correctStudent", id: student.id, role, fields: parsed.data },
          message,
        );
        if (!result) return;
      } else {
        setSaving(true);
        await correctAdminStudent(student.id, parsed.data);
        if (!form.current) return;
        notify(message);
        reload();
      }
      close();
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        close();
        window.location.reload();
        return;
      }
      setErrors({ _form: error.message || "Could not save the correction.", ...error.fields });
    } finally {
      busy.current = false;
      if (!preview) setSaving(false);
    }
  }

  return (
    <form ref={form} className="panel space-y-5 p-5 sm:p-6" onSubmit={submit}>
      <h2>Correct profile</h2>
      <fieldset disabled={saving} className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {field("fullName", { maxLength: 120, minLength: 2 })}
        {field("enrollmentNumber", { maxLength: 40, minLength: 3 })}
        {field("phone", { type: "tel" })}
        {field("branchId", { options: branches })}
        {field("batchYear", { type: "number", min: 2020, max: 2035 })}
        {field("currentSemester", { type: "number", min: 1, max: 10 })}
        <div className="sm:col-span-2 xl:col-span-3">
          {field("reason", {
            multiline: true,
            rows: 2,
            minLength: 3,
            maxLength: 500,
            placeholder: "3–500 characters. Avoid private information.",
          })}
        </div>
      </fieldset>
      <div aria-live="polite" className="space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
        <h3 className="font-semibold">Review changes</h3>
        {!changes.length && <p>Change a profile field to enable saving.</p>}
        {changes.map(([key, value]) => (
          <div key={key} className="grid gap-1 break-words sm:grid-cols-[1fr_2fr_2fr]">
            <span className="font-medium">{profileLabels[key]}</span>
            <span className="text-slate-500">
              <span className="sr-only">Before </span>
              {display(key, student[key])}
            </span>
            <span className="font-medium text-indigo-800">
              <span aria-hidden="true">→ </span>
              <span className="sr-only">After </span>
              {display(key, value)}
            </span>
          </div>
        ))}
      </div>
      {errors._form && (
        <div tabIndex={-1} data-form-error>
          <ErrorNotice>{errors._form}</ErrorNotice>
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Action secondary onClick={close} disabled={saving}>
          Cancel
        </Action>
        <Action type="submit" disabled={saving || !changes.length || draft.reason.trim().length < 3}>
          {saving ? "Saving…" : "Save correction"}
        </Action>
      </div>
    </form>
  );
}
