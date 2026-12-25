import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import { getReadyResumes, pickDefaultResumeId } from "../src/features/student/recruitment-utils.js";
import { applicationIssue, openingState } from "../src/features/student/opening-state.js";
import {
  extractAcademicDraftFromFile,
  matchAcademicRecord,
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

test("the exact deadline closes Apply and missing deadlines never imply an expired opening", () => {
  const deadline = Date.parse(role.deadline);
  assert.equal(openingState(role, deadline - 1).action, "apply");
  assert.equal(openingState(role, deadline).label, "Closed");
  assert.equal(state({ deadline: null }).label, "Unavailable");
  assert.equal(state({ deadline: null, application: { id: "a", status: "SUBMITTED" } }).label, "Applied");
});

test("a definitive restriction takes priority over a missing academic record", () => {
  const result = state({
    eligibility: {
      status: "INELIGIBLE", reasons: ["Branch requirement not satisfied"],
      snapshot: { student: { academicRecordId: null } },
    },
  });
  assert.equal(result.label, "Unavailable");
  assert.equal(result.reason, "Branch requirement not satisfied");
  assert.equal(result.action, undefined);
});

test("blocked applications explain how to resolve the server's specific issue", () => {
  const error = { status: 422, message: "Complete your profile" };
  assert.equal(applicationIssue({ ...error, fields: { phone: "required" } }).href, "/student/profile");
  assert.equal(applicationIssue({ ...error, fields: { academics: "required" } }).href, "/student/academics-resume");
  const eligibility = applicationIssue({
    status: 403, code: "ELIGIBILITY_NOT_MET", message: "Not eligible",
    fields: { _form: "Minimum CGPA requirement not satisfied" },
  });
  assert.equal(eligibility.message, "Minimum CGPA requirement not satisfied");
  assert.match(applicationIssue({ status: 409, message: "Already applied" }).message, /Already applied/);
  for (const status of [0, 200, 503]) {
    const issue = applicationIssue({ status, message: "Unexpected response" });
    assert.match(issue.message, /couldn't confirm/);
    assert.equal(issue.href, "/student/applications");
  }
});

test("only ready attachments with an ID can be selected for an application", () => {
  const resumes = [
    { id: "draft", status: "PENDING", isDefault: true }, { id: "unknown" },
    { status: "READY" }, { id: "first", status: "READY" },
    { id: "current", status: "READY", isDefault: true },
  ];
  assert.deepEqual(getReadyResumes(resumes).map(({ id }) => id), ["first", "current"]);
  assert.equal(pickDefaultResumeId(resumes), "current");
  assert.equal(pickDefaultResumeId(resumes.slice(0, 3)), "");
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

test("résumé import updates only an unambiguous academic record and leaves other degrees alone", () => {
  const ug = { id: "ug", qualification: "UG", passingYear: 2027 };
  const pg = { id: "pg", qualification: "PG", passingYear: 2029 };
  const partial = parseAcademicDraftFromText("Current CGPA: 8.65").fields;
  const undergraduate = parseAcademicDraftFromText("B.Tech, Class of 2027").fields;
  assert.equal(matchAcademicRecord([], undergraduate), null);
  assert.equal(matchAcademicRecord([ug], partial), ug);
  assert.equal(matchAcademicRecord([pg, ug], undergraduate), ug);
  assert.equal(matchAcademicRecord([pg], undergraduate), null);
  assert.equal(matchAcademicRecord([pg, ug], partial), null);
  assert.equal(matchAcademicRecord([ug], { qualification: "UG", passingYear: "2024" }), null);
  assert.equal(matchAcademicRecord([ug, { ...ug, id: "second" }], undergraduate), null);
});
