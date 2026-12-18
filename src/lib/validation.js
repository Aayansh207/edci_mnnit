import { BadRequestError } from "./errors";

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
