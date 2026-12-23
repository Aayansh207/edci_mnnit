import test from "node:test";
import assert from "node:assert/strict";
import {
  extractTextFromPdfBytes,
  parseAcademicDraftFromText,
} from "../src/features/student/resume-extraction.js";

test("extractTextFromPdfBytes reads literal Tj text strings", () => {
  const samplePdf = "%PDF-1.4\nBT (B.Tech MNNIT Allahabad CGPA: 8.75) Tj ET\n%%EOF";
  const bytes = new TextEncoder().encode(samplePdf);
  const text = extractTextFromPdfBytes(bytes);

  assert.match(text, /B\.Tech/);
  assert.match(text, /8\.75/);
});

test("parseAcademicDraftFromText extracts fields and marks sources accurately", () => {
  const draft = parseAcademicDraftFromText(
    "B.Tech Motilal Nehru National Institute of Technology MNNIT Allahabad CGPA: 8.65 Class of 2027 Active Backlogs: 0"
  );

  assert.equal(draft.scannedLikely, false);
  assert.equal(draft.fields.qualification, "UG");
  assert.equal(draft.sources.qualification, "pdf");
  assert.equal(draft.fields.gradeScale, "CGPA_10");
  assert.equal(draft.fields.percentageOrCgpa, "8.65");
  assert.equal(draft.sources.percentageOrCgpa, "pdf");
  assert.equal(draft.fields.passingYear, "2027");
  assert.equal(draft.sources.passingYear, "pdf");
  assert.equal(draft.fields.backlogs, "0");
  assert.equal(draft.sources.backlogs, "pdf");
  assert.equal("rawText" in draft, false);
});

test("parseAcademicDraftFromText handles percentage and leaves missing fields manual", () => {
  const draft = parseAcademicDraftFromText(
    "Class 12 CBSE Percentage: 94.2% Passing year: 2023"
  );

  assert.equal(draft.fields.qualification, "CLASS_12");
  assert.equal(draft.fields.boardOrUniversity, "CBSE");
  assert.equal(draft.fields.gradeScale, "PERCENT_100");
  assert.equal(draft.fields.percentageOrCgpa, "94.2");
  assert.equal(draft.fields.passingYear, "2023");
  assert.equal(draft.sources.institution, "manual");
  assert.equal(draft.sources.backlogs, "manual");
  assert.ok(draft.warnings.length > 0);
});

test("parseAcademicDraftFromText falls back to manual entry for scanned or empty PDFs", () => {
  const draft = parseAcademicDraftFromText("");

  assert.equal(draft.scannedLikely, true);
  assert.equal(draft.extractedCount, 0);
  assert.equal(draft.sources.qualification, "manual");
  assert.equal(draft.sources.institution, "manual");
  assert.match(draft.warnings[0], /manually/i);
});
