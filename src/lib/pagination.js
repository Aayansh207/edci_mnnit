/**
 * @typedef {{page?: number, pageSize?: number, filters?: Record<string,string|number|boolean>}} ListQuery
 */
/**
 * @template T
 * @typedef {{items: T[], total: number, page: number, pageSize: number}} Page
 */

/** @param {ListQuery} query */
export function listParams({ page = 1, pageSize = 8, filters = {} } = {}) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== "") params.set(name, String(value));
  }
  params.set("page", String(page));
  params.set("pageSize", String(pageSize));
  return params;
}

/**
 * @template T
 * @param {T[]} rows
 * @param {ListQuery} query
 * @returns {Page<T>}
 */
export function localPage(rows, { page = 1, pageSize = 8 } = {}) {
  const total = rows.length;
  const current = Math.max(1, Math.min(page, Math.ceil(total / pageSize)));
  const start = (current - 1) * pageSize;
  return { items: rows.slice(start, start + pageSize), page: current, total, pageSize };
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
