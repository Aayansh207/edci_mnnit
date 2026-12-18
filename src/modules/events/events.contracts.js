import { z } from "zod";

export const EVENT_NAMES = {
  OPENING_PUBLISHED: "opening.published",
  APPLICATION_SUBMITTED: "application.submitted",
  APPLICATION_STATUS_CHANGED: "application.status_changed",
  INTERVIEW_SCHEDULED: "interview.scheduled",
  INTERVIEW_UPDATED: "interview.updated",
};

export const openingPublishedEventSchema = z.object({
  openingId: z.string().uuid(),
  companyId: z.string().uuid(),
  companyName: z.string().min(1),
  title: z.string().min(1),
  actorId: z.string().uuid(),
  targetStudentUserIds: z.array(z.string().uuid()).default([]),
});

export const applicationSubmittedEventSchema = z.object({
  applicationId: z.string().uuid(),
  openingId: z.string().uuid(),
  openingTitle: z.string().min(1),
  companyName: z.string().min(1),
  studentUserId: z.string().uuid(),
  resumeId: z.string().uuid(),
  eligibilityStatus: z.string().min(1),
});

export const applicationStatusChangedEventSchema = z.object({
  applicationId: z.string().uuid(),
  studentUserId: z.string().uuid(),
  openingTitle: z.string().min(1),
  companyName: z.string().min(1),
  actorId: z.string().uuid(),
  previousStatus: z.string().min(1),
  newStatus: z.string().min(1),
  remarks: z.string().nullable().optional(),
});

export const interviewScheduledEventSchema = z.object({
  interviewId: z.string().uuid(),
  applicationId: z.string().uuid(),
  studentUserId: z.string().uuid(),
  actorId: z.string().uuid(),
  roundNumber: z.number().int().min(1),
  title: z.string().min(1),
  scheduledAt: z.union([z.date(), z.string().min(1)]),
  mode: z.enum(["ONLINE", "OFFLINE"]),
});

export const interviewUpdatedEventSchema = z.object({
  interviewId: z.string().uuid(),
  applicationId: z.string().uuid(),
  studentUserId: z.string().uuid(),
  actorId: z.string().uuid(),
  previousStatus: z.enum(["SCHEDULED", "RESCHEDULED", "COMPLETED", "CANCELLED"]),
  newStatus: z.enum(["SCHEDULED", "RESCHEDULED", "COMPLETED", "CANCELLED"]),
  title: z.string().min(1),
  scheduledAt: z.union([z.date(), z.string().min(1)]),
});

export const EVENT_SCHEMAS = {
  [EVENT_NAMES.OPENING_PUBLISHED]: openingPublishedEventSchema,
  [EVENT_NAMES.APPLICATION_SUBMITTED]: applicationSubmittedEventSchema,
  [EVENT_NAMES.APPLICATION_STATUS_CHANGED]: applicationStatusChangedEventSchema,
  [EVENT_NAMES.INTERVIEW_SCHEDULED]: interviewScheduledEventSchema,
  [EVENT_NAMES.INTERVIEW_UPDATED]: interviewUpdatedEventSchema,
};

/**
 * Authoritative cross-module event contract register.
 * Failure policy: Audit writes run inside the business transaction;
 * notification writes run best-effort post-commit and never roll back core operations.
 */
export const EVENT_CONTRACTS = {
  [EVENT_NAMES.OPENING_PUBLISHED]: {
    producer: "src/modules/openings/openings.service.js (transitionOpeningStatus)",
    notificationType: "OPENING_PUBLISHED",
    auditAction: "OPENING_PUBLISHED",
    failureBehavior: "Audit is transactional; notification failure is logged and swallowed.",
    owner: "Pravesh (producer) / Shivam (notifications & audit)",
  },
  [EVENT_NAMES.APPLICATION_SUBMITTED]: {
    producer: "src/modules/applications/applications.service.js (applyToOpening)",
    notificationType: "APPLICATION_SUBMITTED",
    auditAction: "APPLICATION_SUBMITTED",
    failureBehavior: "Audit is transactional; notification failure is logged and swallowed.",
    owner: "Pravesh (producer) / Shivam (notifications & audit)",
  },
  [EVENT_NAMES.APPLICATION_STATUS_CHANGED]: {
    producer: "src/modules/applications/applications.service.js (applySingleTransition)",
    notificationType:
      "APPLICATION_VERIFIED | APPLICATION_SHORTLISTED | APPLICATION_REJECTED | DECISION_UPDATED | SYSTEM",
    auditAction: "APPLICATION_{STATUS}",
    failureBehavior: "Audit is transactional; notification failure is logged and swallowed.",
    owner: "Pravesh (producer) / Shivam (notifications & audit)",
  },
  [EVENT_NAMES.INTERVIEW_SCHEDULED]: {
    producer: "src/modules/interviews/interviews.service.js (scheduleInterview)",
    notificationType: "INTERVIEW_SCHEDULED",
    auditAction: "INTERVIEW_SCHEDULED",
    failureBehavior: "Audit is transactional; notification failure is logged and swallowed.",
    owner: "Pravesh (producer) / Shivam (notifications & audit)",
  },
  [EVENT_NAMES.INTERVIEW_UPDATED]: {
    producer: "src/modules/interviews/interviews.service.js (updateInterview)",
    notificationType: "INTERVIEW_RESCHEDULED | INTERVIEW_CANCELLED | SYSTEM",
    auditAction: "INTERVIEW_{STATUS}",
    failureBehavior: "Audit is transactional; notification failure is logged and swallowed.",
    owner: "Pravesh (producer) / Shivam (notifications & audit)",
  },
};

export function validateEventPayload(eventName, payload) {
  const schema = EVENT_SCHEMAS[eventName];
  if (!schema) {
    throw new Error(`Unknown integration event: ${eventName}`);
  }
  return schema.parse(payload);
}
