import { ROLES } from "../../constants/roles.js";

export const APPLICATION_STATUS_VALUES = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "VERIFIED",
  "SHORTLISTED",
  "ON_HOLD",
  "REJECTED",
  "INTERVIEW_SCHEDULED",
  "INTERVIEW_COMPLETED",
  "SELECTED",
  "OFFERED",
  "HIRED",
  "NOT_SELECTED",
  "WITHDRAWN",
];

export const ELIGIBILITY_STATUS_VALUES = [
  "NOT_EVALUATED",
  "ELIGIBLE",
  "INELIGIBLE",
  "NEEDS_REVIEW",
];

export const VERIFICATION_OUTCOMES = ["VERIFIED", "NEEDS_REVIEW", "REJECTED"];

export const TERMINAL_APPLICATION_STATUSES = [
  "REJECTED",
  "HIRED",
  "NOT_SELECTED",
  "WITHDRAWN",
];

/**
 * Statuses allowing student-initiated withdrawal.
 * Configurable policy: students may withdraw anytime before terminal rejection,
 * final hire, or prior withdrawal.
 */
export const WITHDRAWABLE_APPLICATION_STATUSES = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "VERIFIED",
  "SHORTLISTED",
  "ON_HOLD",
  "INTERVIEW_SCHEDULED",
  "INTERVIEW_COMPLETED",
];

/**
 * Final recruitment decision statuses requiring ADMIN or SUPER_ADMIN privilege.
 */
export const FINAL_DECISION_STATUSES = [
  "SELECTED",
  "OFFERED",
  "HIRED",
  "NOT_SELECTED",
];

/**
 * Server-enforced application lifecycle state machine.
 * @type {Record<string, string[]>}
 */
export const ALLOWED_APPLICATION_TRANSITIONS = {
  SUBMITTED: ["UNDER_REVIEW", "VERIFIED", "ON_HOLD", "REJECTED"],
  UNDER_REVIEW: ["VERIFIED", "ON_HOLD", "REJECTED"],
  VERIFIED: ["SHORTLISTED", "UNDER_REVIEW", "ON_HOLD", "REJECTED"],
  SHORTLISTED: ["INTERVIEW_SCHEDULED", "ON_HOLD", "REJECTED", "SELECTED"],
  ON_HOLD: ["UNDER_REVIEW", "VERIFIED", "SHORTLISTED", "REJECTED"],
  INTERVIEW_SCHEDULED: [
    "INTERVIEW_COMPLETED",
    "SHORTLISTED",
    "ON_HOLD",
    "REJECTED",
    "SELECTED",
    "NOT_SELECTED",
  ],
  INTERVIEW_COMPLETED: [
    "INTERVIEW_SCHEDULED",
    "SELECTED",
    "OFFERED",
    "NOT_SELECTED",
    "ON_HOLD",
    "REJECTED",
  ],
  SELECTED: ["OFFERED", "HIRED", "NOT_SELECTED", "REJECTED"],
  OFFERED: ["HIRED", "NOT_SELECTED", "REJECTED"],
  HIRED: [],
  REJECTED: [],
  NOT_SELECTED: [],
  WITHDRAWN: [],
};

export const BULK_ACTIONS = {
  VERIFY: { targetStatus: "VERIFIED", label: "Verify", requiresEligible: true },
  FLAG_FOR_REVIEW: { targetStatus: "UNDER_REVIEW", label: "Flag for review", setsNeedsReview: true },
  SHORTLIST: { targetStatus: "SHORTLISTED", label: "Shortlist", requiresEligible: true },
  HOLD: { targetStatus: "ON_HOLD", label: "Hold" },
  REJECT: { targetStatus: "REJECTED", label: "Reject" },
  MOVE_TO_INTERVIEW: { targetStatus: "INTERVIEW_SCHEDULED", label: "Move to interview" },
  COMPLETE_INTERVIEW: { targetStatus: "INTERVIEW_COMPLETED", label: "Complete interview" },
  SELECT: { targetStatus: "SELECTED", label: "Select", requiresFinalRole: true },
  OFFER: { targetStatus: "OFFERED", label: "Mark offered", requiresFinalRole: true },
  HIRE: { targetStatus: "HIRED", label: "Mark hired", requiresFinalRole: true },
  NOT_SELECTED: { targetStatus: "NOT_SELECTED", label: "Mark not selected", requiresFinalRole: true },
};

export function canTransitionApplicationStatus(fromStatus, toStatus) {
  const allowed = ALLOWED_APPLICATION_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
}

export function isFinalDecisionStatus(status) {
  return FINAL_DECISION_STATUSES.includes(status);
}

export function canRolePerformFinalDecision(role) {
  return role === ROLES.ADMIN || role === ROLES.SUPER_ADMIN;
}

/**
 * Computes UI/API-allowed admin review actions for an application given its status,
 * eligibility, interview round state, and the caller's role.
 * Raw MOVE_TO_INTERVIEW / COMPLETE_INTERVIEW actions are only offered when
 * underlying interview records satisfy synchronization constraints.
 */
export function getAllowedApplicationActions(application, role) {
  const allowedTargets = ALLOWED_APPLICATION_TRANSITIONS[application.status] || [];
  const actions = [];

  const counts =
    application._interviewCounts ??
    (Array.isArray(application.interviews)
      ? {
          active: application.interviews.filter((iv) =>
            ["SCHEDULED", "RESCHEDULED"].includes(iv.status)
          ).length,
          completed: application.interviews.filter((iv) => iv.status === "COMPLETED").length,
        }
      : null);

  for (const [actionKey, config] of Object.entries(BULK_ACTIONS)) {
    if (config.requiresFinalRole && !canRolePerformFinalDecision(role)) continue;
    if (config.setsNeedsReview) {
      if (["SUBMITTED", "UNDER_REVIEW", "VERIFIED", "ON_HOLD"].includes(application.status)) {
        actions.push({
          action: actionKey,
          label: config.label,
          targetStatus: config.targetStatus,
        });
      }
      continue;
    }
    if (!allowedTargets.includes(config.targetStatus)) continue;
    if (actionKey === "MOVE_TO_INTERVIEW" && (!counts || counts.active === 0)) continue;
    if (
      actionKey === "COMPLETE_INTERVIEW" &&
      (!counts || counts.active > 0 || counts.completed === 0)
    ) {
      continue;
    }
    actions.push({
      action: actionKey,
      label: config.label,
      targetStatus: config.targetStatus,
    });
  }

  return actions;
}
