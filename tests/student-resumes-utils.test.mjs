import test from "node:test";
import assert from "node:assert/strict";
import {
  formatFileSize,
  MAX_RESUME_SIZE_BYTES,
  validateResumeSelection,
} from "../src/features/student/resumes-utils.js";

test("MAX_RESUME_SIZE_BYTES equals exactly 1 MB (1,048,576 bytes)", () => {
  assert.equal(MAX_RESUME_SIZE_BYTES, 1048576);
});

test("validateResumeSelection accepts a valid PDF at exactly 1 MB", () => {
  const errors = validateResumeSelection({
    title: "Campus Resume",
    file: {
      name: "resume.pdf",
      type: "application/pdf",
      size: 1048576,
    },
  });

  assert.deepEqual(errors, {});
});

test("validateResumeSelection rejects a PDF one byte over 1 MB", () => {
  const errors = validateResumeSelection({
    title: "Campus Resume",
    file: {
      name: "resume.pdf",
      type: "application/pdf",
      size: 1048577,
    },
  });

  assert.match(errors.file, /1 MB/i);
});

test("validateResumeSelection rejects non-PDF files and empty files", () => {
  const wrongExt = validateResumeSelection({
    title: "Campus Resume",
    file: { name: "resume.docx", type: "application/pdf", size: 2048 },
  });
  assert.ok(wrongExt.file);

  const wrongMime = validateResumeSelection({
    title: "Campus Resume",
    file: { name: "resume.pdf", type: "text/plain", size: 2048 },
  });
  assert.ok(wrongMime.file);

  const emptyFile = validateResumeSelection({
    title: "Campus Resume",
    file: { name: "resume.pdf", type: "application/pdf", size: 0 },
  });
  assert.ok(emptyFile.file);
});

test("formatFileSize displays 1 MB accurately", () => {
  assert.equal(formatFileSize(1048576), "1.00 MB");
  assert.equal(formatFileSize(512 * 1024), "512.0 KB");
});
