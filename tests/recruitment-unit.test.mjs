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
  verifyApplicationSchema,
} from "../src/modules/applications/applications.validation.js";
import {
  canManageInterviewFeedback,
  canTransitionInterviewStatus,
} from "../src/modules/interviews/interviews.constants.js";
import {
  createInterviewFeedbackSchema,
  createInterviewSchema,
} from "../src/modules/interviews/interviews.validation.js";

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
});
