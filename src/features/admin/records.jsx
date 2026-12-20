"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Action, Dialog } from "@/components/shared/recruitment-ui";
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
  useEffect(() => {
    const invalid = Object.keys(fields)
      .map((key) => form.current.elements.namedItem(key))
      .find(Boolean);
    invalid?.focus();
  }, [fields]);
  const router = useRouter();
  const pathname = usePathname();
  const { saving } = useAdmin();
  async function submit(event) {
    event.preventDefault();
    if (saving || busy.current) return;
    const values = {};
    for (const [name, value] of new FormData(event.currentTarget)) {
      values[name] = typeof value === "string" ? value.trim() : value;
      const field = event.currentTarget.elements.namedItem(name);
      if (!values[name] && field && "required" in field && field.required) {
        if ("focus" in field && typeof field.focus === "function") field.focus();
        setError(
          "Enter a value for " +
            (("getAttribute" in field && field.getAttribute("aria-label")) || name) +
            ".",
        );
        return;
      }
    }
    busy.current = true;
    setFields({});
    setError("");
    try {
      setError((await onSave(values)) || "");
    } catch (err) {
      const messages = err.fields ?? normalizeFieldErrors(err.issues);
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
      onSubmit={submit}
      aria-busy={saving}
      className="panel mx-auto max-w-2xl space-y-5 p-6"
    >
      <h1>{title}</h1>
      <fieldset disabled={saving} className="grid min-w-0 gap-5">
        {children}
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-rose-700">
          {error}
          {Object.entries(fields)
            .filter(([key]) => key !== "_form")
            .map(([name, message]) => (
              <span className="mt-1 block" key={name}>
                {form.current?.elements.namedItem(name)?.getAttribute("aria-label") ?? name} — {message}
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
        <Action type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save"}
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
