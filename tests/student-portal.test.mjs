import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import { openingState } from "../src/features/student/opening-state.js";
import {
  extractAcademicDraftFromFile,
  parseAcademicDraftFromText,
  reviewAcademicDraft,
} from "../src/features/student/resume-extraction.js";
import { buildAcademicPayload, academicToForm } from "../src/features/student/academics-utils.js";
import { MAX_RESUME_SIZE_BYTES } from "../src/features/student/resumes-utils.js";

const now = Date.parse("2026-01-01T00:00:00Z");
const role = { status: "PUBLISHED", deadline: "2026-01-02T00:00:00Z", eligibility: { status: "ELIGIBLE" } };
const state = (extra) => openingState({ ...role, ...extra }, now);

test("the openings list and detail share one application state", () => {
  assert.equal(state({}).label, "Open");
  assert.equal(state({}).action, "apply");
  for (const [status, label] of [
    ["SUBMITTED", "Applied"], ["INTERVIEW_SCHEDULED", "Interview scheduled"],
    ["SHORTLISTED", "Shortlisted"], ["WITHDRAWN", "Withdrawn"],
  ]) {
    const result = state({ status: "CLOSED", application: { id: "x", status } });
    assert.equal(result.label, label);
    assert.equal(result.action, "application");
  }
});

test("blocked or incomplete openings never invite a duplicate or invalid submit", () => {
  assert.equal(state({ deadline: new Date(now).toISOString() }).label, "Closed");
  for (const variant of [
    { status: "DRAFT" }, { status: "CLOSED" }, { deadline: "invalid" },
    { eligibility: null }, { eligibility: { status: "INELIGIBLE" } },
    { eligibility: { status: "ELIGIBLE", isAcceptingApplications: false } },
  ]) assert.notEqual(state(variant).action, "apply");
  assert.equal(state({ eligibility: { status: "NEEDS_REVIEW" } }).action, "apply");
  assert.equal(state({ eligibility: { snapshot: { student: { academicRecordId: null } } } }).action, "academics");
});

test("a compressed PDF yields editable academic fields without retaining unstructured content", async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage().drawText("Personal notes\nB.Tech MNNIT Allahabad\nCGPA: 8.75\nClass of 2027\nActive backlogs: 0", {
    size: 13, x: 48, y: 710,
  });
  const file = new File([new Uint8Array(await pdf.save())], "private-resume.pdf", { type: "application/pdf" });
  const draft = await extractAcademicDraftFromFile(file);
  assert.equal(draft.fields.institution, "MNNIT Allahabad");
  assert.equal(draft.fields.passingYear, "2027");
  assert.equal(draft.fields.backlogs, "0");
  assert.equal(draft.fields.percentageOrCgpa, "8.75");
  assert.doesNotMatch(JSON.stringify(draft), /private-resume|Personal notes|%PDF/);
});

test("local import rejects oversized and invalid PDFs before parsing", async () => {
  const file = { name: "resume.pdf", type: "application/pdf", size: MAX_RESUME_SIZE_BYTES + 1 };
  await assert.rejects(extractAcademicDraftFromFile(file), /1 MB/);
  await assert.rejects(extractAcademicDraftFromFile(new File(["abc"], "fake.pdf")), /not a PDF/);
});

test("a partial update keeps previous fields and sends only confirmed changes", () => {
  const saved = { id: "record", qualification: "PG", institution: "Example College",
    passingYear: 2027, boardOrUniversity: "Example Board", percentageOrCgpa: 8, gradeScale: "CGPA_10", backlogs: 0 };
  const draft = parseAcademicDraftFromText("Current CGPA: 8.65");
  const { fields, sources } = reviewAcademicDraft(draft, saved);
  assert.equal(fields.qualification, "PG");
  assert.equal(sources.institution, "saved");
  fields.percentageOrCgpa = "8.7";
  assert.deepEqual(buildAcademicPayload(fields, academicToForm(saved), false), {
    percentageOrCgpa: 8.7, gradeScale: "CGPA_10",
  });
  assert.equal(draft.fields.percentageOrCgpa, "8.65");
});
