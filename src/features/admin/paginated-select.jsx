"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";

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
  const [pageData, setPageData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [cachedLabel, setCachedLabel] = useState(selectedLabel);

  useEffect(() => {
    if (selectedLabel) setCachedLabel(selectedLabel);
    if (!value) setCachedLabel("");
  }, [selectedLabel, value]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPageNumber(1);
      setDebouncedSearch(search.trim());
    }, 200);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(
    async (signal) => {
      if (!open) return;
      setLoading(true);
      setError("");
      try {
        const result = await fetchPage({ page: pageNumber, pageSize, search: debouncedSearch }, signal);
        setPageData(result);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setError(err?.message || "Could not load options.");
      } finally {
        setLoading(false);
      }
    },
    [open, fetchPage, pageNumber, pageSize, debouncedSearch]
  );

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [open, load]);

  const totalPages = pageData ? Math.max(1, Math.ceil(pageData.total / pageData.pageSize)) : 1;
  const displayLabel = value ? cachedLabel || selectedLabel || value : allLabel || "Select…";

  return (
    <div className="relative grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
      <span>{label}</span>
      {name && (
        <input type="hidden" name={name} aria-label={label} value={value || ""} required={required} />
      )}
      <div className="flex min-h-10 w-full items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 font-normal focus-within:outline focus-within:outline-indigo-500">
        <button
          type="button"
          aria-label={label}
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
        >
          <span className={`truncate ${value ? "text-slate-900" : "text-slate-500"}`}>
            {displayLabel}
          </span>
          <Search size={14} className="shrink-0 text-slate-400" />
        </button>
        {value && !required && (
          <button
            type="button"
            aria-label={`Clear ${label}`}
            onClick={() => {
              setCachedLabel("");
              onChange("", null);
              setOpen(false);
            }}
            className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
          <div className="mb-2 flex items-center gap-2">
            <input
              type="search"
              aria-label={`Search ${label}`}
              placeholder={placeholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="min-h-9 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-normal focus:outline-indigo-500"
              autoFocus
            />
            <button
              type="button"
              aria-label={`Close ${label} picker`}
              onClick={() => setOpen(false)}
              className="grid size-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
            >
              <X size={15} />
            </button>
          </div>

          {allLabel && (
            <button
              type="button"
              onClick={() => {
                setCachedLabel("");
                onChange("", null);
                setOpen(false);
              }}
              className="mb-1 w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              {allLabel}
            </button>
          )}

          {error ? (
            <p className="py-2 text-xs text-rose-700">{error}</p>
          ) : loading ? (
            <p className="py-3 text-center text-xs text-slate-500">Loading…</p>
          ) : !pageData?.items?.length ? (
            <p className="py-3 text-center text-xs text-slate-500">{emptyText}</p>
          ) : (
            <ul role="listbox" aria-label={`${label} options`} className="max-h-52 space-y-1 overflow-auto">
              {pageData.items.map((item) => {
                const optionValue = getOptionValue(item);
                const optionLabel = getOptionLabel(item);
                const meta = getOptionMeta(item);
                const isSelected = optionValue === value;
                return (
                  <li key={optionValue}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        setCachedLabel(optionLabel);
                        onChange(optionValue, item);
                        setOpen(false);
                      }}
                      className={`w-full rounded-lg px-2.5 py-2 text-left text-sm font-normal transition ${
                        isSelected
                          ? "bg-indigo-50 font-medium text-indigo-700"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span className="block truncate">{optionLabel}</span>
                      {meta && <span className="block truncate text-xs text-slate-500">{meta}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {pageData && pageData.total > pageData.pageSize && (
            <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-xs font-normal text-slate-600">
              <span>
                Page {pageData.page} of {totalPages} ({pageData.total})
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={`Previous ${label} page`}
                  disabled={pageData.page <= 1}
                  onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                  className="rounded p-1 hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  aria-label={`Next ${label} page`}
                  disabled={pageData.page >= totalPages}
                  onClick={() => setPageNumber((p) => Math.min(totalPages, p + 1))}
                  className="rounded p-1 hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
