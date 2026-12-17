import { listParams } from "./pagination.js";

export class ApiError extends Error {
  constructor(message, status, fields = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fields = fields;
  }
}

/**
 * Same-origin requests use the Clerk session cookie.
 * @template T
 * @param {string} path
 * @param {RequestInit} [options]
 * @returns {Promise<T>}
 */
export async function requestJson(path, options = {}) {
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  if (typeof options.body === "string") headers.set("Content-Type", "application/json");
  let response;
  try {
    response = await fetch("/api/" + path.replace(/^\/+/, ""), {
      ...options,
      headers,
      credentials: "same-origin",
    });
  } catch (error) {
    if (options.signal?.aborted || error.name === "AbortError") throw error;
    throw new ApiError("Could not reach the server. Check your connection and retry.", 0);
  }
  if (response.status === 204) return undefined;
  const data = await response.json().catch((error) => {
    if (options.signal?.aborted || error.name === "AbortError") throw error;
    return null;
  });
  if (!response.ok || data?.success === false || data === null) {
    const fallback =
      response.status === 401 ? "Session expired. Sign in again." : "Unable to complete the request.";
    throw new ApiError(
      data?.message || data?.error?.message || fallback,
      response.status,
      data?.errors ?? data?.error?.fields,
    );
  }
  return data;
}

/**
 * Accept a page directly or under data. Map backend-specific shapes here once agreed.
 * @template T
 * @param {string} path
 * @param {import("./pagination.js").ListQuery} query
 * @param {AbortSignal} [signal]
 * @returns {Promise<import("./pagination.js").Page<T>>}
 */
export async function requestPage(path, query, signal) {
  const response = await requestJson(path + "?" + listParams(query), { signal });
  const page = response?.data ?? response;
  if (
    !Array.isArray(page?.items) ||
    !Number.isInteger(page.total) ||
    page.total < page.items.length ||
    !Number.isInteger(page.page) ||
    page.page < 1 ||
    !Number.isInteger(page.pageSize) ||
    page.pageSize < 1
  ) {
    throw new ApiError("Unexpected list response.", 502);
  }
  return page;
}

/**
 * @template T
 * @param {string} path
 * @param {"POST" | "PATCH" | "PUT"} method
 * @param {object} fields
 * @param {AbortSignal} [signal]
 * @returns {Promise<T>}
 */
export function sendJson(path, method, fields, signal) {
  return requestJson(path, { method, body: JSON.stringify(fields), signal });
}
