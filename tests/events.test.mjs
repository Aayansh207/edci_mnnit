import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  EVENT_CONTRACTS,
  EVENT_NAMES,
  validateEventPayload,
} from "../src/modules/events/events.contracts.js";

const UUID_1 = "550e8400-e29b-41d4-a716-446655440001";
const UUID_2 = "550e8400-e29b-41d4-a716-446655440002";
const UUID_3 = "550e8400-e29b-41d4-a716-446655440003";

describe("Cross-module event contracts", () => {
  it("defines contracts for all 5 required integration events", () => {
    const expected = [
      "opening.published",
      "application.submitted",
      "application.status_changed",
      "interview.scheduled",
      "interview.updated",
    ];
    assert.deepEqual(Object.values(EVENT_NAMES), expected);
    for (const name of expected) {
      assert.ok(EVENT_CONTRACTS[name].producer);
      assert.ok(EVENT_CONTRACTS[name].notificationType);
      assert.ok(EVENT_CONTRACTS[name].auditAction);
      assert.ok(EVENT_CONTRACTS[name].failureBehavior);
    }
  });

  it("validates payloads for all 5 event schemas and rejects invalid ones", () => {
    const published = /** @type {any} */ (
      validateEventPayload(EVENT_NAMES.OPENING_PUBLISHED, {
        openingId: UUID_1,
        companyId: UUID_2,
        companyName: "Acme Labs",
        title: "Backend Intern",
        actorId: UUID_3,
        targetStudentUserIds: [UUID_1],
      })
    );
    assert.equal(published.openingId, UUID_1);

    const submitted = /** @type {any} */ (
      validateEventPayload(EVENT_NAMES.APPLICATION_SUBMITTED, {
        applicationId: UUID_1,
        openingId: UUID_2,
        openingTitle: "Backend Intern",
        companyName: "Acme Labs",
        studentUserId: UUID_3,
        resumeId: UUID_1,
        eligibilityStatus: "ELIGIBLE",
      })
    );
    assert.equal(submitted.applicationId, UUID_1);

    const statusChanged = /** @type {any} */ (
      validateEventPayload(EVENT_NAMES.APPLICATION_STATUS_CHANGED, {
        applicationId: UUID_1,
        studentUserId: UUID_2,
        openingTitle: "Backend Intern",
        companyName: "Acme Labs",
        actorId: UUID_3,
        previousStatus: "SUBMITTED",
        newStatus: "VERIFIED",
        remarks: "Verified",
      })
    );
    assert.equal(statusChanged.newStatus, "VERIFIED");

    const scheduled = /** @type {any} */ (
      validateEventPayload(EVENT_NAMES.INTERVIEW_SCHEDULED, {
        interviewId: UUID_1,
        applicationId: UUID_2,
        studentUserId: UUID_3,
        actorId: UUID_1,
        roundNumber: 1,
        title: "Technical Round 1",
        scheduledAt: new Date("2030-01-15T10:00:00.000Z"),
        mode: "ONLINE",
      })
    );
    assert.equal(scheduled.roundNumber, 1);

    const updated = /** @type {any} */ (
      validateEventPayload(EVENT_NAMES.INTERVIEW_UPDATED, {
        interviewId: UUID_1,
        applicationId: UUID_2,
        studentUserId: UUID_3,
        actorId: UUID_1,
        previousStatus: "SCHEDULED",
        newStatus: "RESCHEDULED",
        title: "Technical Round 1",
        scheduledAt: "2030-01-16T10:00:00.000Z",
      })
    );
    assert.equal(updated.newStatus, "RESCHEDULED");

    assert.throws(() =>
      validateEventPayload(EVENT_NAMES.APPLICATION_SUBMITTED, { applicationId: "bad-uuid" })
    );
  });

  it("reconciles every event contract producer name with actual service exports", () => {
    const rootDir = process.cwd();
    for (const contract of Object.values(EVENT_CONTRACTS)) {
      const match = contract.producer.match(/^([^\s]+)\s+\(([^)]+)\)/);
      assert.ok(match, `Invalid producer format: ${contract.producer}`);
      const [, relPath, fnName] = match;
      const source = fs.readFileSync(path.join(rootDir, relPath), "utf8");
      const fnRegex = new RegExp(`function\\s+${fnName}\\b`);
      assert.match(source, fnRegex, `Producer ${fnName} not found in ${relPath}`);
    }
  });
});
