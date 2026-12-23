import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createResumeSchema,
  completeResumeSchema,
  MAX_RESUME_SIZE_BYTES,
} from "../resumes.validation.js";

describe("PB-04: resume validation schemas", () => {
  it("accepts a valid PDF resume up to exactly 1 MiB", () => {
    const parsed = createResumeSchema.parse({
      title: "SDE Resume",
      originalName: "prabhat_cv.pdf",
      mimeType: "application/pdf",
      sizeBytes: MAX_RESUME_SIZE_BYTES,
      isDefault: true,
    });

    assert.equal(MAX_RESUME_SIZE_BYTES, 1048576);
    assert.equal(parsed.isDefault, true);
    assert.equal(parsed.mimeType, "application/pdf");
  });

  it("rejects non-PDF extensions, invalid MIME types, zero/oversized files", () => {
    assert.throws(() =>
      createResumeSchema.parse({
        title: "Bad",
        originalName: "cv.docx",
        mimeType: "application/pdf",
        sizeBytes: 1024,
      })
    );

    assert.throws(() =>
      createResumeSchema.parse({
        title: "Bad",
        originalName: "cv.pdf",
        mimeType: "text/plain",
        sizeBytes: 1024,
      })
    );

    assert.throws(() =>
      createResumeSchema.parse({
        title: "Bad",
        originalName: "cv.pdf",
        mimeType: "application/pdf",
        sizeBytes: MAX_RESUME_SIZE_BYTES + 1,
      })
    );

    assert.throws(() =>
      createResumeSchema.parse({
        title: "Bad",
        originalName: "cv.pdf",
        mimeType: "application/pdf",
        sizeBytes: 0,
      })
    );
  });

  it("parses completeResumeSchema with optional isDefault", () => {
    assert.deepEqual(completeResumeSchema.parse({}), {});
    assert.deepEqual(completeResumeSchema.parse({ isDefault: true }), { isDefault: true });
  });
});
