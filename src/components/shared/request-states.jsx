"use client";
import { useEffect } from "react";
import { CheckCircle2, CircleAlert, Inbox, X } from "lucide-react";

export function LoadingRecords() {
  return (
    <div role="status" className="space-y-5 motion-safe:animate-pulse">
      <span className="sr-only">Loading records</span>
      <div className="h-8 w-48 rounded-lg bg-slate-200" />
      <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-6">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="grid grid-cols-3 gap-6">
            <div className="h-4 rounded bg-slate-200" />
            <div className="h-4 rounded bg-slate-100" />
            <div className="h-4 rounded bg-slate-100" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmptyState({ title, action, actionLabel }) {
  return (
    <div
      role="status"
      className="grid justify-items-center gap-3 rounded-xl bg-white p-10 text-center text-sm text-slate-600"
    >
      <Inbox size={28} aria-hidden="true" className="text-slate-400" />
      {title}
      {action && (
        <button type="button" className="font-semibold text-indigo-700 hover:underline" onClick={action}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorNotice({ children, retry, dismiss }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
    >
      <CircleAlert size={18} aria-hidden="true" />
      <p className="min-w-0 flex-1 break-words">{children}</p>
      {retry && (
        <button className="min-h-10 font-semibold underline" type="button" onClick={retry}>
          Retry
        </button>
      )}
      {dismiss && (
        <button aria-label="Dismiss error" onClick={dismiss} type="button">
          <X size={18} />
        </button>
      )}
    </div>
  );
}

export function Notification({ children, dismiss }) {
  useEffect(() => {
    const timer = setTimeout(dismiss, 4000);
    return () => clearTimeout(timer);
  }, [dismiss]);
  return (
    <div
      role="status"
      className="fixed bottom-5 right-5 z-20 flex max-w-[90vw] items-center gap-3 rounded-xl bg-slate-900 px-5 py-3 text-sm text-white shadow-lg"
    >
      <CheckCircle2 size={18} className="shrink-0 text-emerald-400" aria-hidden="true" />
      {children}
      <button
        className="grid size-8 shrink-0 place-items-center"
        aria-label="Dismiss message"
        onClick={dismiss}
      >
        <X size={16} />
      </button>
    </div>
  );
}
