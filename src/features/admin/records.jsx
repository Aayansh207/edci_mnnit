"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Action, Dialog, FieldErrors } from "@/components/shared/recruitment-ui";
import { normalizeFieldErrors } from "@/lib/api-client";
import { useAdmin } from "./workspace";

export function useSaveRecord(section, record) {
  const { base, save } = useAdmin();
  const router = useRouter();
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  return async (fields, notice) => {
    const result = await save({ type: "upsert", section, id: record?.id, fields }, notice);
    if (!result) return false;
    if (!record && active.current) router.replace(base + "/" + section + "/" + result.record.id);
    return true;
  };
}

export function RecordForm({ title, cancel, onSave, children }) {
  const [error, setError] = useState("");
  const [fields, setFields] = useState({});
  const form = useRef(null);
  const busy = useRef(false);
  const [retryAt, setRetryAt] = useState(0);
  const { saving } = useAdmin();
  useEffect(() => {
    if (!retryAt) return;
    const timer = setTimeout(() => setRetryAt(0), Math.max(0, retryAt - Date.now()));
    return () => clearTimeout(timer);
  }, [retryAt]);
  useEffect(() => {
    if (saving || !error) return;
    const invalid = form.current?.querySelector('[aria-invalid="true"], [data-invalid="true"]');
    (invalid ?? form.current?.querySelector('[role="alert"]'))?.focus();
  }, [error, fields, saving]);
  const router = useRouter();
  const pathname = usePathname();
  async function submit(event) {
    event.preventDefault();
    if (saving || retryAt || busy.current) return;
    const values = {};
    for (const [name, value] of new FormData(event.currentTarget)) {
      values[name] = typeof value === "string" ? value.trim() : value;
      const field = event.currentTarget.elements.namedItem(name);
      if (!values[name] && field && "required" in field && field.required) {
        setFields({ [name]: "This field is required." });
        setError("Complete the required fields.");
        return;
      }
    }
    busy.current = true;
    setFields({});
    setError("");
    try {
      setError((await onSave(values)) || "");
    } catch (err) {
      const messages = { ...(err.fields ?? normalizeFieldErrors(err.issues)) };
      if (messages.meetingLink || messages.venue)
        messages.locationValue = messages.meetingLink ?? messages.venue;
      if (err.retryAt) setRetryAt(err.retryAt);
      setFields(messages);
      setError(
        messages._form ||
          (err.issues ? "Check the highlighted fields." : err.message) ||
          "Could not save changes.",
      );
    } finally {
      busy.current = false;
    }
  }
  return (
    <form
      ref={form}
      onChange={(event) => {
        if (!event.target.name || !fields[event.target.name]) return;
        const updated = { ...fields };
        delete updated[event.target.name];
        setFields(updated);
        setError("");
      }}
      onSubmit={submit}
      aria-busy={saving}
      className="panel mx-auto max-w-2xl space-y-5 p-6"
    >
      <h1>{title}</h1>
      <fieldset disabled={saving} className="grid min-w-0 gap-5">
        <FieldErrors.Provider value={fields}>{children}</FieldErrors.Provider>
      </fieldset>
      {error && (
        <p role="alert" tabIndex={-1} className="break-words text-sm text-rose-700">
          {error}
          {Object.entries(fields)
            .filter(
              ([key]) =>
                key !== "_form" &&
                !["meetingLink", "venue"].includes(key) &&
                !form.current?.elements.namedItem(key),
            )
            .map(([key, message]) => (
              <span key={key} className="block">
                {message}
              </span>
            ))}
        </p>
      )}
      <div className="flex justify-end gap-3">
        <Action
          disabled={saving}
          secondary
          onClick={cancel || (() => router.replace(pathname.replace(/\/new$/, "")))}
        >
          Cancel
        </Action>
        <Action type="submit" disabled={saving || !!retryAt}>
          {saving ? "Saving…" : retryAt ? "Please wait…" : "Save"}
        </Action>
      </div>
    </form>
  );
}

export function Missing({ section }) {
  const { base } = useAdmin();
  return (
    <div className="panel p-6">
      <p role="alert">This record is unavailable.</p>
      <Link className="text-link" href={base + "/" + section}>
        Back to {section}
      </Link>
    </div>
  );
}

export function Details({ title, back, fields, children }) {
  return (
    <section className="panel space-y-6 p-6">
      <Link className="text-link" href={back}>
        ← Back to list
      </Link>
      <h1 className="break-words">{title}</h1>
      <dl className="grid gap-5 sm:grid-cols-2">
        {Object.entries(fields).map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="mb-1 text-sm text-slate-500">{label}</dt>
            <dd className="whitespace-pre-wrap break-words font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </section>
  );
}

export function ConfirmAction({ label, subject, confirm, description }) {
  const { saving } = useAdmin();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Action disabled={saving} secondary onClick={() => setOpen(true)}>
        {label}
      </Action>
      {open && (
        <Dialog close={close} title={label + " " + subject + "?"}>
          {description && <p className="mb-5 text-sm text-slate-600">{description}</p>}
          <div className="flex justify-end gap-3">
            <Action secondary onClick={close}>
              Cancel
            </Action>
            <Action
              disabled={saving}
              onClick={() => {
                close();
                confirm();
              }}
            >
              Confirm
            </Action>
          </div>
        </Dialog>
      )}
    </>
  );
}
