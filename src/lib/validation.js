import { z } from "zod";
import { BadRequestError } from "./errors.js";

const uuidSchema = z.string().uuid();

/**
 * Validates that a dynamic route parameter is a valid UUID.
 */
export function parseUuidParam(value, label = "id") {
  const parsed = uuidSchema.safeParse(value);
  if (!parsed.success) {
    throw new BadRequestError(`Invalid ${label}: expected a valid UUID`);
  }
  return parsed.data;
}

/**
 * Parses and validates a JSON request body against a Zod schema.
 */
export async function parseBody(request, schema) {
  let rawBody;
  try {
    rawBody = await request.json();
  } catch {
    throw new BadRequestError("Request body must be valid JSON");
  }

  return schema.parse(rawBody);
}

/**
 * Reads the request body once as text so genuinely empty bodies follow the
 * schema's optional-body contract, malformed JSON returns 400 BAD_REQUEST, and
 * schema validation failures propagate to handleApiError as 422 VALIDATION_ERROR.
 */
export async function parseOptionalBody(request, schema) {
  let rawText = "";
  try {
    rawText = await request.text();
  } catch {
    throw new BadRequestError("Unable to read request body");
  }

  if (rawText.trim() === "") {
    return schema.parse(undefined);
  }

  let parsedJson;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new BadRequestError("Request body must be valid JSON");
  }

  return schema.parse(parsedJson);
}

/**
 * Validates that a year/month/day triple represents a real Gregorian calendar date
 * (rejecting rollovers such as 2026-02-30).
 */
export function isValidCalendarDate(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export const INSTITUTE_TIMEZONE = "Asia/Kolkata";
export const INSTITUTE_TIMEZONE_OFFSET = "+05:30";

/**
 * Parses a YYYY-MM-DD (interpreted in institute timezone Asia/Kolkata) or full
 * ISO-8601 datetime string into a Date, rejecting invalid calendar dates.
 * Returns `null` when invalid or `undefined` when empty.
 */
export function parseInstituteDateInput(val, { endOfDay = false } = {}) {
  if (val === undefined || val === null) return undefined;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val;
  }
  if (typeof val !== "string") return null;

  const trimmed = val.trim();
  if (trimmed === "") return undefined;

  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    const timePart = endOfDay ? "23:59:59.999" : "00:00:00.000";
    const parsed = new Date(`${trimmed}T${timePart}${INSTITUTE_TIMEZONE_OFFSET}`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  // Require an explicit ISO-8601 date prefix with valid calendar date
  const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})T/.exec(trimmed);
  if (!isoDateMatch) return null;
  const year = Number(isoDateMatch[1]);
  const month = Number(isoDateMatch[2]);
  const day = Number(isoDateMatch[3]);
  if (!isValidCalendarDate(year, month, day)) return null;

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Parses and validates URLSearchParams against a Zod schema.
 */
export function parseQuery(searchParams, schema) {
  const raw = Object.fromEntries(searchParams.entries());
  return schema.parse(raw);
}
