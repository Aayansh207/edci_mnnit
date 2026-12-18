import { z } from "zod";
import { BadRequestError } from "./errors";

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
 * Parses and validates URLSearchParams against a Zod schema.
 */
export function parseQuery(searchParams, schema) {
  const raw = Object.fromEntries(searchParams.entries());
  return schema.parse(raw);
}
