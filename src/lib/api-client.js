export class ApiError extends Error {
  constructor(message, status, fields = {}) {
    super(message);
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
  const response = await fetch("/api/" + path.replace(/^\/+/, ""), {
    ...options,
    headers,
    credentials: "same-origin",
  });
  if (response.status === 204) return undefined;
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success === false || data === null) {
    const fallback =
      response.status === 401 ? "Session expired. Sign in again." : "Unable to complete the request.";
    throw new ApiError(data?.message || fallback, response.status, data?.errors);
  }
  return data;
}
