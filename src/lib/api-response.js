import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "./errors";

/**
 * Standard 200 OK JSON response.
 */
export function ok(data, meta = undefined) {
  const body = meta !== undefined ? { success: true, data, meta } : { success: true, data };
  return NextResponse.json(body, { status: 200 });
}

/**
 * Standard 201 Created JSON response.
 */
export function created(data) {
  return NextResponse.json({ success: true, data }, { status: 201 });
}

/**
 * Converts known application, Zod, and Prisma errors into consistent JSON responses.
 */
export function handleApiError(error) {
  const response = errorResponse(error);
  if (response.status >= 500) {
    const requestId = crypto.randomUUID();
    response.headers.set("X-Request-ID", requestId);
    console.error("[API_ERROR]", JSON.stringify({
      requestId, status: response.status, release: process.env.RELEASE_SHA || "local",
      code: error instanceof AppError ? error.code : "INTERNAL_ERROR",
    }));
  }
  return response;
}

function errorResponse(error) {
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        },
      },
      { status: error.statusCode }
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid request payload",
          details: error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
      },
      { status: 422 }
    );
  }

  // Prisma known request errors (e.g., unique constraint / foreign key)
  if (error && typeof error === "object" && "code" in error) {
    if (error.code === "P2002") {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "CONFLICT",
            message: "A record with the same unique value already exists",
          },
        },
        { status: 409 }
      );
    }

    if (error.code === "P2025") {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "NOT_FOUND",
            message: "Requested record was not found",
          },
        },
        { status: 404 }
      );
    }
  }

  return NextResponse.json(
    {
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected error occurred",
      },
    },
    { status: 500 }
  );
}
