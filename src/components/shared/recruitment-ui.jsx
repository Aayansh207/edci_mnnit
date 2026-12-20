"use client";

import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { localPage } from "@/lib/pagination";
import { EmptyState } from "./request-states";
import { Button } from "@/components/ui/button";

export function Action({ children, secondary = false, ...props }) {
  return (
    <Button
      type="button"
      variant="ghost"
      className={`min-h-10 px-4 focus-visible:ring-2 focus-visible:ring-indigo-400 ${
        secondary
          ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
          : "bg-indigo-600 text-white hover:bg-indigo-700"
      }`}
      {...props}
    >
      {children}
    </Button>
  );
}

export const FieldErrors = createContext({});

export function Field({ label, options, multiline, ...props }) {
  const errors = useContext(FieldErrors);
  const message = props.name && errors[props.name];
  const messageId = useId();
  const Control = options ? "select" : multiline ? "textarea" : "input";
  return (
    <label className="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
      {label}
      <Control
        aria-label={label}
        aria-invalid={message ? true : undefined}
        aria-describedby={message ? messageId : undefined}
        className="min-h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 font-normal focus:outline-indigo-500"
        {...props}
      >
        {options?.map((option) => (
          <option key={option.value ?? option} value={option.value ?? option}>
            {option.label ?? option}
          </option>
        ))}
      </Control>
      {message && (
        <span className="break-words text-sm font-normal text-rose-700" id={messageId}>
          {message}
        </span>
      )}
    </label>
  );
}

export function Dialog({ title, close, children }) {
  const dialog = useRef(null);
  const heading = useId();
  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element.showModal();
    element.querySelector("[data-initial-focus]")?.focus();
    return () => {
      element.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      className="max-h-[90dvh] w-[min(32rem,92vw)] rounded-2xl bg-white p-4 text-slate-900 shadow-xl sm:p-6 backdrop:bg-slate-950/45"
    >
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 id={heading} className="min-w-0 break-words text-lg font-semibold">
          {title}
        </h2>
        <button
          type="button"
          className="grid size-10 shrink-0 place-items-center"
          aria-label="Close dialog"
          onClick={close}
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}

const tones = {
  green: "bg-emerald-50 text-emerald-800",
  amber: "bg-amber-50 text-amber-800",
  red: "bg-rose-50 text-rose-700",
  gray: "bg-slate-100 text-slate-600",
  blue: "bg-indigo-50 text-indigo-700",
};

export function Badge({ children, tone = "blue" }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${tones[tone]}`}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

// A controlled page already contains just the rows returned by the server.
export function DataTable({
  headers,
  rows,
  renderRow,
  empty = "No matching records.",
  pageSize = 8,
  page,
  onPageChange,
}) {
  const [local, setLocal] = useState(1);
  const result = page ?? localPage(rows, { page: local, pageSize });
  const count = Math.ceil(result.total / result.pageSize);
  const current = result.page;
  const setPage = page ? onPageChange : setLocal;
  const area = useRef(null);
  const [overflowing, setOverflowing] = useState(false);
  const hasRows = result.items.length > 0;
  useEffect(() => {
    const node = area.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setOverflowing(node.scrollWidth > node.clientWidth));
    observer.observe(node);
    observer.observe(node.querySelector("table"));
    return () => observer.disconnect();
  }, [hasRows]);
  if (!result.items.length) return <EmptyState title={empty} />;
  return (
    <>
      {overflowing && (
        <p className="border-t border-slate-100 px-5 py-2 text-xs text-slate-600">
          Scroll horizontally for more columns.
        </p>
      )}
      <div
        ref={area}
        className="overflow-x-auto focus-visible:outline-offset-[-2px]"
        role="region"
        aria-label="Records"
        tabIndex={overflowing ? 0 : undefined}
      >
        <table className="w-full whitespace-nowrap text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              {headers.map((header, index) => (
                <th scope="col" key={index} className="px-5 py-3 font-medium">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {result.items.map((row) => (
              <tr key={row.id} className="text-slate-600 hover:bg-slate-50/60 [&>td]:px-5 [&>td]:py-4">
                {renderRow(row)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {count > 1 && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 p-3 text-sm">
          <button
            type="button"
            className="grid size-10 place-items-center rounded-lg hover:bg-slate-100"
            disabled={current === 1}
            aria-label="Previous page"
            onClick={() => setPage(current - 1)}
          >
            <ChevronLeft />
          </button>
          <span role="status">
            Page {current} of {count}
          </span>
          <button
            type="button"
            className="grid size-10 place-items-center rounded-lg hover:bg-slate-100"
            disabled={current === count}
            aria-label="Next page"
            onClick={() => setPage(current + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </>
  );
}
