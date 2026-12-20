import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ApiError, normalizeFieldErrors, requestJson } from "../src/lib/api-client.js";

describe("SH-02 API client validation & error handling", () => {
  it("converts backend error.details into fields while preserving code, status, and original details", async (t) => {
    const details = [
      { path: "phone", message: "Enter a valid phone number" },
      { path: "email", message: "Invalid email format" },
      { path: "email", message: "Must be an institute email" },
      { path: ["company", "website"], message: "Must be https://" },
      { path: ["items", 0, "title"], message: "Title is required" },
      { path: "", message: "Form-level summary error" },
      "Eligibility criterion failed",
    ];

    t.mock.method(globalThis, "fetch", async () =>
      Response.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid request payload",
            details,
          },
        },
        { status: 422 }
      )
    );

    await assert.rejects(
      requestJson("v1/student/profile", { method: "PATCH", body: "{}" }),
      (error) => {
        assert.ok(error instanceof ApiError);
        assert.equal(error.status, 422);
        assert.equal(error.code, "VALIDATION_ERROR");
        assert.equal(error.message, "Invalid request payload");
        assert.deepEqual(error.details, details);
        assert.equal(error.fields.phone, "Enter a valid phone number");
        assert.equal(
          error.fields.email,
          "Invalid email format; Must be an institute email"
        );
        assert.equal(error.fields["company.website"], "Must be https://");
        assert.equal(error.fields["items.0.title"], "Title is required");
        assert.equal(
          error.fields._form,
          "Form-level summary error; Eligibility criterion failed"
        );
        return true;
      }
    );
  });

  it("preserves legacy error.fields and top-level errors maps", () => {
    const merged = normalizeFieldErrors(
      [{ path: "phone", message: "Too short" }],
      { name: "Required" }
    );
    assert.deepEqual(merged, {
      name: "Required",
      phone: "Too short",
    });
  });

  it("preserves ELIGIBILITY_NOT_MET code on 403", async (t) => {
    t.mock.method(globalThis, "fetch", async () =>
      Response.json(
        {
          success: false,
          error: {
            code: "ELIGIBILITY_NOT_MET",
            message: "You do not meet the opening eligibility criteria",
            details: ["Minimum CPI/CGPA requirement not satisfied"],
          },
        },
        { status: 403 }
      )
    );

    await assert.rejects(
      requestJson("v1/student/openings/123/apply", { method: "POST", body: "{}" }),
      (error) =>
        error instanceof ApiError &&
        error.status === 403 &&
        error.code === "ELIGIBILITY_NOT_MET" &&
        error.fields._form === "Minimum CPI/CGPA requirement not satisfied"
    );
  });

  it("handles empty response body and non-JSON server failures gracefully", async (t) => {
    const fetchMock = t.mock.method(
      globalThis,
      "fetch",
      async () => new Response("", { status: 500 })
    );

    await assert.rejects(
      requestJson("v1/admin/dashboard"),
      (error) =>
        error instanceof ApiError &&
        error.status === 500 &&
        error.message === "Unable to complete the request." &&
        Object.keys(error.fields).length === 0
    );

    fetchMock.mock.mockImplementation(
      async () => new Response("<html>Bad Gateway</html>", { status: 502 })
    );

    await assert.rejects(
      requestJson("v1/admin/dashboard"),
      (error) =>
        error instanceof ApiError &&
        error.status === 502 &&
        error.message === "Unable to complete the request."
    );
  });

  it("propagates AbortError without converting it to a network ApiError", async (t) => {
    const controller = new AbortController();
    const abortErr = new DOMException("Aborted", "AbortError");
    const fetchMock = t.mock.method(globalThis, "fetch", async () => {
      controller.abort();
      throw abortErr;
    });

    await assert.rejects(
      requestJson("v1/student/openings", { signal: controller.signal }),
      (error) => error === abortErr
    );

    // Abort during response body read
    const bodyAbortController = new AbortController();
    fetchMock.mock.mockImplementation(
      async () =>
        /** @type {Response} */ (
          /** @type {unknown} */ ({
            ok: true,
            status: 200,
            text: async () => {
              bodyAbortController.abort();
              throw abortErr;
            },
          })
        )
    );

    await assert.rejects(
      requestJson("v1/student/openings", { signal: bodyAbortController.signal }),
      (error) => error === abortErr
    );
  });
});
