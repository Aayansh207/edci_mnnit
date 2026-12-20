"use client";

import { useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { Dialog, FieldErrors } from "@/components/shared/recruitment-ui";
import { ErrorNotice } from "@/components/shared/request-states";
import { useAdminRequest } from "./use-admin-request";

/**
 * Searchable, server-paginated selector so dropdowns never truncate at 100 rows.
 * Renders a hidden input carrying `value` so native FormData forms work seamlessly.
 */
export function PaginatedSearchSelect({
  label,
  name,
  value,
  selectedLabel = "",
  onChange,
  fetchPage,
  getOptionValue = (item) => item.id,
  getOptionLabel = (item) => item.name,
  getOptionMeta = () => "",
  placeholder = "Search...",
  emptyText = "No matching records.",
  allLabel = "",
  required = false,
  pageSize = 10,
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [pageNumber, setPageNumber] = useState(1);

  const [cachedLabel, setCachedLabel] = useState(selectedLabel);
  const trigger = useRef(null);
  const list = useRef(null);
  const errorId = useId();
  const fieldError = useContext(FieldErrors)[name];

  useEffect(() => {
    if (!value || selectedLabel) setCachedLabel(value ? selectedLabel : "");
  }, [selectedLabel, value]);

  useEffect(() => {
    if (search.trim() === debouncedSearch) return;
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 200);
    return () => clearTimeout(timer);
  }, [search, debouncedSearch]);

  const request = useCallback(
    (signal) => fetchPage({ page: pageNumber, pageSize, search: debouncedSearch }, signal),
    [fetchPage, pageNumber, pageSize, debouncedSearch],
  );
  const waiting = search.trim() !== debouncedSearch;
  const { data, loading, error, retry } = useAdminRequest(open && !waiting ? request : null);
  const totalPages = data ? Math.ceil(data.total / data.pageSize) : 0;
  const display = value ? selectedLabel || cachedLabel || value : allLabel || "Select…";

  function close() {
    setOpen(false);
    setSearch("");
    setDebouncedSearch("");
    setPageNumber(1);
    trigger.current?.focus();
  }
  function choose(item) {
    const next = item ? getOptionValue(item) : "";
    onChange(next, item);
    setCachedLabel(item ? getOptionLabel(item) : "");
    close();
  }
  function navigate(event) {
    if (event.key === "Enter" && event.target.type === "search") event.preventDefault();
    if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    const options = Array.from(list.current?.querySelectorAll("button") ?? []);
    const index = options.indexOf(event.target);
    const next = event.key === "ArrowDown" ? index + 1 : index < 0 ? options.length - 1 : index - 1;
    options[next]?.focus();
  }

  return (
    <div className="grid min-w-0 content-start gap-1.5 text-sm font-medium text-slate-700">
      <span>{label}</span>
      {name && <input type="hidden" name={name} value={value || ""} required={required} />}
      <div className="flex min-h-10 min-w-0 items-center rounded-lg border border-slate-200 bg-white px-3 font-normal">
        <button
          type="button"
          ref={trigger}
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={open}
          data-invalid={fieldError ? true : undefined}
          aria-describedby={fieldError ? errorId : undefined}
          onClick={() => setOpen(true)}
          className="flex min-h-10 min-w-0 flex-1 items-center justify-between gap-2 text-left"
        >
          <span className="truncate">{display}</span>
          <Search size={16} className="shrink-0" />
        </button>
        {value && !required && (
          <button
            type="button"
            aria-label={"Clear " + label}
            className="ml-2 p-2"
            onClick={() => choose(null)}
          >
            <X size={16} />
          </button>
        )}
      </div>
      {fieldError && (
        <span className="text-rose-700" id={errorId}>
          {fieldError}
        </span>
      )}
      {open && (
        <Dialog title={label} close={close}>
          <div className="space-y-3" onKeyDown={navigate}>
            <input
              data-initial-focus
              type="search"
              aria-label={"Search " + label}
              maxLength={120}
              value={search}
              placeholder={placeholder}
              onChange={(event) => {
                setSearch(event.target.value);
                setPageNumber(1);
              }}
              className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal"
            />
            {allLabel && (
              <button type="button" className="text-link" onClick={() => choose(null)}>
                {allLabel}
              </button>
            )}
            {error ? (
              <ErrorNotice retry={retry}>{error.message}</ErrorNotice>
            ) : waiting || loading ? (
              <p role="status">Loading options…</p>
            ) : !data?.items.length ? (
              <p role="status">{emptyText}</p>
            ) : (
              <ul
                ref={list}
                aria-label={label + " options"}
                className="max-h-[42dvh] space-y-1 overflow-y-auto"
              >
                {data.items.map((item) => {
                  const id = getOptionValue(item);
                  const meta = getOptionMeta(item);
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        aria-pressed={id === value}
                        onClick={() => choose(item)}
                        className="block w-full break-words rounded-lg p-3 text-left hover:bg-slate-100 focus-visible:outline-offset-[-2px] aria-pressed:bg-indigo-50"
                      >
                        {getOptionLabel(item)}
                        {meta && <span className="block text-xs text-slate-600">{meta}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-1 border-t pt-2 text-xs">
                <button
                  type="button"
                  aria-label={"Previous " + label + " page"}
                  className="p-2"
                  disabled={pageNumber === 1}
                  onClick={() => setPageNumber(pageNumber - 1)}
                >
                  <ChevronLeft size={18} />
                </button>
                <span role="status">
                  Page {pageNumber} of {totalPages} ({data.total})
                </span>
                <button
                  type="button"
                  aria-label={"Next " + label + " page"}
                  className="p-2"
                  disabled={pageNumber === totalPages}
                  onClick={() => setPageNumber(pageNumber + 1)}
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            )}
          </div>
        </Dialog>
      )}
    </div>
  );
}
