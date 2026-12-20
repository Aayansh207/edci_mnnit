import { ROLES } from "../../constants/roles.js";

export const INTERVIEW_MODES = ["ONLINE", "OFFLINE"];
export const INTERVIEW_STATUSES = ["SCHEDULED", "RESCHEDULED", "COMPLETED", "CANCELLED"];
export const INTERVIEW_RECOMMENDATIONS = ["STRONG_YES", "YES", "HOLD", "NO"];

// Aligned with SRS §6.4 / §7.2 and ALLOWED_APPLICATION_TRANSITIONS:
// applicants must be SHORTLISTED before entering the interview stage.
export const SCHEDULABLE_APPLICATION_STATUSES = [
  "SHORTLISTED",
  "INTERVIEW_SCHEDULED",
  "INTERVIEW_COMPLETED",
];

/**
 * Helper to validate that a URL uses strict HTTPS protocol.
 */
export function isHttpsMeetingLink(value) {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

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
