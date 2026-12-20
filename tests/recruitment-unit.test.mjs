import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canTransitionOpeningStatus,
  getAllowedOpeningActions,
  OPENING_STATUSES,
} from "../src/modules/openings/openings.constants.js";
import {
  createOpeningSchema,
  updateOpeningSchema,
} from "../src/modules/openings/openings.validation.js";
import {
  createCompanySchema,
  updateCompanySchema,
  updateCompanyStatusSchema,
} from "../src/modules/companies/companies.validation.js";
import {
  canRolePerformFinalDecision,
  canTransitionApplicationStatus,
  getAllowedApplicationActions,
  isFinalDecisionStatus,
  WITHDRAWABLE_APPLICATION_STATUSES,
} from "../src/modules/applications/applications.constants.js";
import {
  applyToOpeningSchema,
  bulkApplicationActionSchema,
  eligibilityOverrideSchema,
  listAdminApplicationsQuerySchema,
  verifyApplicationSchema,
  withdrawApplicationSchema,
} from "../src/modules/applications/applications.validation.js";
import {
  canManageInterviewFeedback,
  canTransitionInterviewStatus,
  isHttpsMeetingLink,
  SCHEDULABLE_APPLICATION_STATUSES,
} from "../src/modules/interviews/interviews.constants.js";
import {
  createInterviewFeedbackSchema,
  createInterviewSchema,
  updateInterviewSchema,
} from "../src/modules/interviews/interviews.validation.js";
import { listStudentOpeningsQuerySchema } from "../src/modules/openings/openings.validation.js";
import {
  isValidCalendarDate,
  parseInstituteDateInput,
  parseOptionalBody,
} from "../src/lib/validation.js";
import { BadRequestError } from "../src/lib/errors.js";

const SAMPLE_UUID = "550e8400-e29b-41d4-a716-446655440000";

describe("Opening lifecycle state machine and validation", () => {
  it("allows only valid opening transitions", () => {
    assert.equal(canTransitionOpeningStatus(OPENING_STATUSES.DRAFT, OPENING_STATUSES.PUBLISHED), true);
    assert.equal(canTransitionOpeningStatus(OPENING_STATUSES.DRAFT, OPENING_STATUSES.ARCHIVED), true);
    assert.equal(canTransitionOpeningStatus(OPENING_STATUSES.DRAFT, OPENING_STATUSES.CLOSED), false);

    assert.equal(canTransitionOpeningStatus(OPENING_STATUSES.PUBLISHED, OPENING_STATUSES.PAUSED), true);
    assert.equal(canTransitionOpeningStatus(OPENING_STATUSES.PUBLISHED, OPENING_STATUSES.CLOSED), true);
    assert.equal(canTransitionOpeningStatus(OPENING_STATUSES.PUBLISHED, OPENING_STATUSES.DRAFT), false);

    assert.equal(canTransitionOpeningStatus(OPENING_STATUSES.PAUSED, OPENING_STATUSES.PUBLISHED), true);
    assert.equal(canTransitionOpeningStatus(OPENING_STATUSES.PAUSED, OPENING_STATUSES.CLOSED), true);

    assert.equal(canTransitionOpeningStatus(OPENING_STATUSES.CLOSED, OPENING_STATUSES.ARCHIVED), true);
    assert.equal(canTransitionOpeningStatus(OPENING_STATUSES.CLOSED, OPENING_STATUSES.PUBLISHED), false);

    assert.equal(canTransitionOpeningStatus(OPENING_STATUSES.ARCHIVED, OPENING_STATUSES.PUBLISHED), false);
    assert.deepEqual(getAllowedOpeningActions(OPENING_STATUSES.ARCHIVED), []);
  });

  it("rejects opening with minSemester greater than maxSemester", () => {
    const parsed = createOpeningSchema.safeParse({
      companyId: SAMPLE_UUID,
      title: "Backend Intern",
      description: "Build APIs with Next.js and Prisma.",
      employmentType: "INTERN",
      workMode: "HYBRID",
      minSemester: 7,
      maxSemester: 5,
      deadline: "2030-01-01",
    });
    assert.equal(parsed.success, false);

    const validUpdate = updateOpeningSchema.safeParse({ minSemester: 5, maxSemester: 8 });
    assert.equal(validUpdate.success, true);
  });
});

describe("Company validation", () => {
  it("normalizes empty optional strings to null and validates status", () => {
    const parsed = createCompanySchema.parse({
      name: "Orbit Labs",
      website: "",
      contactEmail: "",
      contactPhone: "",
      industry: "Software",
    });
    assert.equal(parsed.website, null);
    assert.equal(parsed.contactEmail, null);
    assert.equal(parsed.contactPhone, null);
    assert.equal(parsed.status, "ACTIVE");

    assert.equal(updateCompanyStatusSchema.safeParse({ status: "INACTIVE" }).success, true);
    assert.equal(updateCompanyStatusSchema.safeParse({ status: "DELETED" }).success, false);
  });
});

describe("Application lifecycle, permissions, and validation", () => {
  it("enforces valid application status transitions and terminal locks", () => {
    assert.equal(canTransitionApplicationStatus("SUBMITTED", "VERIFIED"), true);
    assert.equal(canTransitionApplicationStatus("SUBMITTED", "HIRED"), false);
    assert.equal(canTransitionApplicationStatus("VERIFIED", "SHORTLISTED"), true);
    assert.equal(canTransitionApplicationStatus("SHORTLISTED", "INTERVIEW_SCHEDULED"), true);
    assert.equal(canTransitionApplicationStatus("WITHDRAWN", "SUBMITTED"), false);
    assert.equal(canTransitionApplicationStatus("REJECTED", "SHORTLISTED"), false);
    assert.equal(canTransitionApplicationStatus("HIRED", "REJECTED"), false);
  });

  it("gates final recruitment decisions and hides them from HR action lists", () => {
    assert.equal(isFinalDecisionStatus("SELECTED"), true);
    assert.equal(isFinalDecisionStatus("OFFERED"), true);
    assert.equal(isFinalDecisionStatus("HIRED"), true);
    assert.equal(isFinalDecisionStatus("NOT_SELECTED"), true);
    assert.equal(isFinalDecisionStatus("SHORTLISTED"), false);

    assert.equal(canRolePerformFinalDecision("HR"), false);
    assert.equal(canRolePerformFinalDecision("ADMIN"), true);
    assert.equal(canRolePerformFinalDecision("SUPER_ADMIN"), true);

    const hrActions = getAllowedApplicationActions({ status: "INTERVIEW_COMPLETED" }, "HR").map(
      (a) => a.action
    );
    assert.ok(!hrActions.includes("SELECT"));
    assert.ok(!hrActions.includes("OFFER"));
    assert.ok(!hrActions.includes("HIRE"));

    const adminActions = getAllowedApplicationActions(
      { status: "INTERVIEW_COMPLETED" },
      "ADMIN"
    ).map((a) => a.action);
    assert.ok(adminActions.includes("SELECT"));
    assert.ok(adminActions.includes("OFFER"));
  });

  it("protects terminal statuses from student withdrawal", () => {
    assert.ok(WITHDRAWABLE_APPLICATION_STATUSES.includes("SUBMITTED"));
    assert.ok(WITHDRAWABLE_APPLICATION_STATUSES.includes("SHORTLISTED"));
    assert.ok(!WITHDRAWABLE_APPLICATION_STATUSES.includes("WITHDRAWN"));
    assert.ok(!WITHDRAWABLE_APPLICATION_STATUSES.includes("REJECTED"));
    assert.ok(!WITHDRAWABLE_APPLICATION_STATUSES.includes("HIRED"));
  });

  it("validates apply, verify, bulk-action, and eligibility override payloads", () => {
    assert.equal(applyToOpeningSchema.safeParse({ resumeId: SAMPLE_UUID }).success, true);
    assert.equal(applyToOpeningSchema.safeParse({ resumeId: "not-a-uuid" }).success, false);

    assert.equal(verifyApplicationSchema.safeParse({ outcome: "VERIFIED" }).success, true);
    assert.equal(verifyApplicationSchema.safeParse({ outcome: "NEEDS_REVIEW" }).success, true);
    assert.equal(verifyApplicationSchema.safeParse({ outcome: "OTHER" }).success, false);

    assert.equal(
      bulkApplicationActionSchema.safeParse({
        applicationIds: [SAMPLE_UUID],
        action: "VERIFY",
      }).success,
      true
    );
    assert.equal(
      bulkApplicationActionSchema.safeParse({ applicationIds: [], action: "VERIFY" }).success,
      false
    );

    assert.equal(
      eligibilityOverrideSchema.safeParse({
        eligibilityStatus: "ELIGIBLE",
        reason: "Approved by placement committee",
      }).success,
      true
    );
    assert.equal(
      eligibilityOverrideSchema.safeParse({
        eligibilityStatus: "ELIGIBLE",
        reason: "no",
      }).success,
      false
    );
  });
});

describe("Interview lifecycle, feedback access, and validation", () => {
  it("enforces interview status transitions and feedback staff roles", () => {
    assert.equal(canTransitionInterviewStatus("SCHEDULED", "RESCHEDULED"), true);
    assert.equal(canTransitionInterviewStatus("SCHEDULED", "COMPLETED"), true);
    assert.equal(canTransitionInterviewStatus("SCHEDULED", "CANCELLED"), true);
    assert.equal(canTransitionInterviewStatus("COMPLETED", "CANCELLED"), false);
    assert.equal(canTransitionInterviewStatus("CANCELLED", "SCHEDULED"), false);

    assert.equal(canManageInterviewFeedback("STUDENT"), false);
    assert.equal(canManageInterviewFeedback("HR"), false);
    assert.equal(canManageInterviewFeedback("ADMIN"), true);
    assert.equal(canManageInterviewFeedback("SUPER_ADMIN"), true);
  });

  it("requires HTTPS link for online interviews and venue for offline interviews", () => {
    const validOnline = createInterviewSchema.safeParse({
      applicationId: SAMPLE_UUID,
      title: "Technical Round 1",
      scheduledAt: "2030-01-10T10:00:00Z",
      mode: "ONLINE",
      meetingLink: "https://meet.example.com/room-1",
    });
    assert.equal(validOnline.success, true);

    const insecureOnline = createInterviewSchema.safeParse({
      applicationId: SAMPLE_UUID,
      title: "Technical Round 1",
      scheduledAt: "2030-01-10T10:00:00Z",
      mode: "ONLINE",
      meetingLink: "http://meet.example.com/room-1",
    });
    assert.equal(insecureOnline.success, false);

    const missingVenue = createInterviewSchema.safeParse({
      applicationId: SAMPLE_UUID,
      title: "Technical Round 1",
      scheduledAt: "2030-01-10T10:00:00Z",
      mode: "OFFLINE",
    });
    assert.equal(missingVenue.success, false);

    assert.equal(
      createInterviewFeedbackSchema.safeParse({
        rating: 8.5,
        feedback: "Strong fundamentals and problem solving.",
        recommendation: "STRONG_YES",
      }).success,
      true
    );
  });

  it("PV-01: updateCompanySchema forbids status mutation and preserves omitted fields", () => {
    const partial = updateCompanySchema.parse({ description: "New description", website: "" });
    assert.equal("status" in partial, false);
    assert.equal("contactEmail" in partial, false);
    assert.equal(partial.website, null);
    assert.equal(updateCompanySchema.safeParse({ description: "x", status: "ACTIVE" }).success, false);
    assert.equal(updateCompanySchema.safeParse({ unknownField: "nope" }).success, false);
  });

  it("PV-02: updateOpeningSchema preserves omitted arrays, allows explicit clears, and parses IST deadlines", () => {
    const titleOnly = updateOpeningSchema.parse({ title: "Updated Title" });
    assert.equal("eligibleBranchIds" in titleOnly, false);
    assert.equal("eligibleBatchYears" in titleOnly, false);

    const yearsOnly = updateOpeningSchema.parse({ eligibleBatchYears: [2027] });
    assert.deepEqual(yearsOnly.eligibleBatchYears, [2027]);
    assert.equal("eligibleBranchIds" in yearsOnly, false);

    const branchesOnly = updateOpeningSchema.parse({ eligibleBranchIds: [SAMPLE_UUID] });
    assert.deepEqual(branchesOnly.eligibleBranchIds, [SAMPLE_UUID]);
    assert.equal("eligibleBatchYears" in branchesOnly, false);

    const clearBranches = updateOpeningSchema.parse({ eligibleBranchIds: [] });
    assert.deepEqual(clearBranches.eligibleBranchIds, []);
    assert.equal("eligibleBatchYears" in clearBranches, false);

    // Date-only deadline uses institute timezone (Asia/Kolkata, end of day IST = 18:29:59.999Z)
    const istDeadline = updateOpeningSchema.parse({ deadline: "2030-06-01" });
    assert.equal(istDeadline.deadline.toISOString(), "2030-06-01T18:29:59.999Z");

    // Reject impossible calendar date and unknown status field
    assert.equal(updateOpeningSchema.safeParse({ deadline: "2026-02-30" }).success, false);
    assert.equal(updateOpeningSchema.safeParse({ title: "T", status: "PUBLISHED" }).success, false);
  });

  it("PV-03: parseOptionalBody handles empty, valid, malformed JSON, and invalid withdrawal payloads", async () => {
    const makeReq = (body) =>
      new Request("http://127.0.0.1:3000/api/v1/student/applications/x/withdraw", {
        method: "POST",
        ...(body !== undefined ? { body, headers: { "Content-Type": "application/json" } } : {}),
      });

    assert.deepEqual(await parseOptionalBody(makeReq(undefined), withdrawApplicationSchema), {});
    assert.deepEqual(await parseOptionalBody(makeReq("   \n "), withdrawApplicationSchema), {});
    assert.deepEqual(await parseOptionalBody(makeReq("{}"), withdrawApplicationSchema), {});
    assert.deepEqual(
      await parseOptionalBody(makeReq(JSON.stringify({ remarks: "Accepted offer" })), withdrawApplicationSchema),
      { remarks: "Accepted offer" }
    );
    assert.deepEqual(
      await parseOptionalBody(makeReq(JSON.stringify({ remarks: "   " })), withdrawApplicationSchema),
      { remarks: null }
    );
    const maxRemarks = "a".repeat(2000);
    assert.equal(
      (await parseOptionalBody(makeReq(JSON.stringify({ remarks: maxRemarks })), withdrawApplicationSchema)).remarks.length,
      2000
    );

    await assert.rejects(
      () => parseOptionalBody(makeReq("{bad-json"), withdrawApplicationSchema),
      (err) => err instanceof BadRequestError && err.statusCode === 400
    );
    await assert.rejects(
      () => parseOptionalBody(makeReq(JSON.stringify({ remarks: 42 })), withdrawApplicationSchema),
      (err) => err instanceof Error && err.name === "ZodError"
    );
    await assert.rejects(
      () => parseOptionalBody(makeReq(JSON.stringify({ remarks: "a".repeat(2001) })), withdrawApplicationSchema),
      (err) => err instanceof Error && err.name === "ZodError"
    );
    await assert.rejects(
      () => parseOptionalBody(makeReq("null"), withdrawApplicationSchema),
      (err) => err instanceof Error && err.name === "ZodError"
    );
  });

  it("PV-04: enforces SHORTLISTED interview entry, strict HTTPS links, and synced action lists", () => {
    assert.ok(!SCHEDULABLE_APPLICATION_STATUSES.includes("VERIFIED"));
    assert.ok(SCHEDULABLE_APPLICATION_STATUSES.includes("SHORTLISTED"));

    assert.equal(isHttpsMeetingLink("https://meet.example.com/room"), true);
    assert.equal(isHttpsMeetingLink("http://meet.example.com/room"), false);
    assert.equal(isHttpsMeetingLink("javascript:alert(1)"), false);
    assert.equal(isHttpsMeetingLink("https://"), false);

    assert.equal(
      updateInterviewSchema.safeParse({ meetingLink: "http://insecure.example.com" }).success,
      false
    );
    assert.equal(
      updateInterviewSchema.safeParse({
        scheduledAt: "2030-05-02T12:00:00Z",
        endAt: "2030-05-02T11:00:00Z",
      }).success,
      false
    );

    // Without active interview rounds, MOVE_TO_INTERVIEW is hidden from allowedActions
    const shortlistedNoRounds = getAllowedApplicationActions(
      { status: "SHORTLISTED", interviews: [] },
      "ADMIN"
    ).map((a) => a.action);
    assert.ok(!shortlistedNoRounds.includes("MOVE_TO_INTERVIEW"));

    const shortlistedWithActive = getAllowedApplicationActions(
      { status: "SHORTLISTED", interviews: [{ status: "SCHEDULED" }] },
      "ADMIN"
    ).map((a) => a.action);
    assert.ok(shortlistedWithActive.includes("MOVE_TO_INTERVIEW"));

    // COMPLETE_INTERVIEW requires zero active rounds and at least one completed round
    const scheduledStillActive = getAllowedApplicationActions(
      { status: "INTERVIEW_SCHEDULED", interviews: [{ status: "SCHEDULED" }] },
      "ADMIN"
    ).map((a) => a.action);
    assert.ok(!scheduledStillActive.includes("COMPLETE_INTERVIEW"));

    const scheduledReadyToComplete = getAllowedApplicationActions(
      { status: "INTERVIEW_SCHEDULED", interviews: [{ status: "COMPLETED" }] },
      "ADMIN"
    ).map((a) => a.action);
    assert.ok(scheduledReadyToComplete.includes("COMPLETE_INTERVIEW"));
  });

  it("PV-07: validates eligibilityStatus, calendar dates, date ranges, and schedulable filter", () => {
    assert.equal(isValidCalendarDate(2026, 2, 28), true);
    assert.equal(isValidCalendarDate(2026, 2, 30), false);
    assert.equal(isValidCalendarDate(2024, 2, 29), true);
    assert.equal(parseInstituteDateInput("2026-02-30"), null);
    assert.equal(
      parseInstituteDateInput("2030-06-01", { endOfDay: true })?.toISOString(),
      "2030-06-01T18:29:59.999Z"
    );

    assert.equal(
      listStudentOpeningsQuerySchema.parse({ eligibilityStatus: "ELIGIBLE" }).eligibilityStatus,
      "ELIGIBLE"
    );
    assert.equal(
      listStudentOpeningsQuerySchema.safeParse({ eligibilityStatus: "INVALID" }).success,
      false
    );

    const validRange = listAdminApplicationsQuerySchema.parse({
      submittedFrom: "2026-12-01",
      submittedTo: "2026-12-10",
      schedulable: "true",
    });
    assert.equal(validRange.schedulable, true);
    assert.equal(validRange.submittedFrom.toISOString(), "2026-11-30T18:30:00.000Z");
    assert.equal(validRange.submittedTo.toISOString(), "2026-12-10T18:29:59.999Z");

    assert.equal(
      listAdminApplicationsQuerySchema.safeParse({ submittedFrom: "not-a-date" }).success,
      false
    );
    assert.equal(
      listAdminApplicationsQuerySchema.safeParse({ submittedDate: "2026-02-30" }).success,
      false
    );
    assert.equal(
      listAdminApplicationsQuerySchema.safeParse({
        submittedFrom: "2026-12-20",
        submittedTo: "2026-12-01",
      }).success,
      false
    );
  });
});
