import { ROLES } from "../../constants/roles.js";

export const INTERVIEW_MODES = ["ONLINE", "OFFLINE"];
export const INTERVIEW_STATUSES = ["SCHEDULED", "RESCHEDULED", "COMPLETED", "CANCELLED"];
export const INTERVIEW_RECOMMENDATIONS = ["STRONG_YES", "YES", "HOLD", "NO"];

export const SCHEDULABLE_APPLICATION_STATUSES = [
  "VERIFIED",
  "SHORTLISTED",
  "INTERVIEW_SCHEDULED",
  "INTERVIEW_COMPLETED",
];

/**
 * Valid interview status transitions.
 * @type {Record<string, string[]>}
 */
export const ALLOWED_INTERVIEW_TRANSITIONS = {
  SCHEDULED: ["RESCHEDULED", "COMPLETED", "CANCELLED"],
  RESCHEDULED: ["RESCHEDULED", "COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

export function canTransitionInterviewStatus(fromStatus, toStatus) {
  const allowed = ALLOWED_INTERVIEW_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
}

export function canManageInterviewFeedback(role) {
  return role === ROLES.ADMIN || role === ROLES.SUPER_ADMIN;
}
