import { sortFields, sortRows } from "./table-sort.js";

/**
 * @typedef {{field: string, direction: string}} TableSort
 * @typedef {{page?: number, pageSize?: number, filters?: Record<string,string|number|boolean>, sort?: TableSort}} ListQuery
 */
/**
 * @template T
 * @typedef {{items: T[], total: number, page: number, pageSize: number, sortableFields?: string[]}} Page
 */

/** @param {ListQuery} query */
export function listParams({ page = 1, pageSize = 8, filters = {}, sort } = {}) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== "") params.set(name, String(value));
  }
  if (sort?.field && ["asc", "desc"].includes(sort.direction)) {
    params.set("sortBy", sort.field);
    params.set("sortDirection", sort.direction);
  }
  params.set("page", String(page));
  params.set("pageSize", String(pageSize));
  return params;
}

/**
 * @template T
 * @param {T[]} rows
 * @param {ListQuery} query
 * @param {Array<{field: string, value?: (row: T) => unknown}>} [columns]
 * @returns {Page<T>}
 */
export function localPage(rows, { page = 1, pageSize = 8, sort } = {}, columns = []) {
  const total = rows.length;
  const current = Math.max(1, Math.min(page, Math.ceil(total / pageSize)));
  const start = (current - 1) * pageSize;
  const ordered = sortRows(rows, columns, sort);
  return {
    items: ordered.slice(start, start + pageSize),
    page: current,
    total,
    pageSize,
    ...(columns.length > 0 && { sortableFields: sortFields(columns) }),
  };
}

// Retain only explicitly advertised sort keys when adapting a live page.
export function sortCapabilities(page, columns) {
  if (!Array.isArray(page.sortableFields)) return {};
  return { sortableFields: sortFields(columns).filter((key) => page.sortableFields.includes(key)) };
}

/**
 * Builds a standardized server-side page payload matching `requestPage`.
 *
 * @template T
 * @param {{ items: T[], total: number, page: number, pageSize: number }} result
 * @returns {Page<T>}
 */
export function buildPage({ items, total, page, pageSize }) {
  return { items, total, page, pageSize };
}
