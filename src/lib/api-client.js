import { listParams } from "./pagination.js";

export class ApiError extends Error {
  /**
   * @param {string} message
   * @param {number} status
   * @param {Record<string, string>} [fields]
   * @param {{ code?: string, details?: unknown, retryAt?: number }} [meta]
   */
  constructor(message, status, fields = {}, meta = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fields = fields;
    this.code = meta.code;
    this.details = meta.details;
    this.retryAt = meta.retryAt;
  }
}

// Retry-After can contain a delay in seconds or an absolute HTTP date.
export function retryDeadline(header, now = Date.now()) {
  if (!header?.trim()) return undefined;
  const raw = header.trim();
  const value = /^\d+$/.test(raw) ? now + Number(raw) * 1000 : Date.parse(raw);
  return Number.isFinite(value) && value > now ? value : undefined;
}

function appendFieldMessage(fields, key, message) {
  if (!message) return;
  if (!fields[key]) {
    fields[key] = message;
  } else if (!fields[key].split("; ").includes(message)) {
    fields[key] = `${fields[key]}; ${message}`;
  }
}

function normalizeIssuePath(path) {
  if (Array.isArray(path)) {
    return path.length > 0 ? path.map(String).join(".") : "_form";
  }
  if (typeof path === "string") {
    const trimmed = path.trim();
    return trimmed.length > 0 ? trimmed : "_form";
  }
  return "_form";
}

/**
 * Converts backend `error.details` issues and legacy `errors` / `error.fields` maps
 * into a flat `{ [path]: string }` field-error map. Empty paths and plain string
 * reasons map to `_form`.
 *
 * @param {unknown} details
 * @param {unknown} legacyFields
 * @returns {Record<string, string>}
 */
export function normalizeFieldErrors(details, legacyFields) {
  /** @type {Record<string, string>} */
  const fields = {};

  if (legacyFields && typeof legacyFields === "object" && !Array.isArray(legacyFields)) {
    for (const [key, value] of Object.entries(legacyFields)) {
      if (typeof value === "string" && value.trim()) {
        appendFieldMessage(fields, key || "_form", value);
      }
    }
  }

  if (Array.isArray(details)) {
    for (const issue of details) {
      if (typeof issue === "string") {
        appendFieldMessage(fields, "_form", issue);
        continue;
      }
      if (issue && typeof issue === "object") {
        const msg = typeof issue.message === "string" ? issue.message : "";
        if (!msg) continue;
        const key = normalizeIssuePath(issue.path);
        appendFieldMessage(fields, key, msg);
      }
    }
  }

  return fields;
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
    if (options.signal?.aborted || error?.name === "AbortError") throw error;
    throw new ApiError("Could not reach the server. Check your connection and retry.", 0);
  }
  if (response.status === 204) return undefined;

  let text = "";
  try {
    text = await response.text();
  } catch (error) {
    if (options.signal?.aborted || error?.name === "AbortError") throw error;
    text = "";
  }

  let data = null;
  if (text && text.trim().length > 0) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok || data?.success === false || data === null) {
    const fallback =
      response.status === 401 ? "Session expired. Sign in again." : "Unable to complete the request.";
    if (response.status >= 500 && path.startsWith("v1/admin/")) {
      const message = data
        ? "The recruitment service is temporarily unavailable. Check the record before repeating a change."
        : fallback;
      throw new ApiError(message, response.status);
    }
    const code = data?.error?.code ?? data?.code;
    const details = data?.error?.details ?? data?.details;
    const fields = normalizeFieldErrors(details, data?.errors ?? data?.error?.fields);
    const retryAt =
      response.status === 429 ? retryDeadline(response.headers.get("Retry-After")) : undefined;
    const wait = retryAt
      ? " Retry after " + Math.max(1, Math.ceil((retryAt - Date.now()) / 1000)) + " seconds."
      : "";
    const message = data?.error?.message || data?.message || fallback;
    throw new ApiError(message + wait, response.status, fields, { code, details, retryAt });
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
