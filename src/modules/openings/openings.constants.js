export const OPENING_STATUSES = {
  DRAFT: "DRAFT",
  PUBLISHED: "PUBLISHED",
  PAUSED: "PAUSED",
  CLOSED: "CLOSED",
  ARCHIVED: "ARCHIVED",
};

export const EMPLOYMENT_TYPES = ["FULL_TIME", "INTERN", "PART_TIME", "CONTRACT"];
export const WORK_MODES = ["ONSITE", "REMOTE", "HYBRID"];

/**
 * Valid opening status transitions keyed by current status.
 * @type {Record<string, string[]>}
 */
export const ALLOWED_OPENING_TRANSITIONS = {
  DRAFT: ["PUBLISHED", "ARCHIVED"],
  PUBLISHED: ["PAUSED", "CLOSED"],
  PAUSED: ["PUBLISHED", "CLOSED"],
  CLOSED: ["ARCHIVED"],
  ARCHIVED: [],
};

/**
 * Maps current opening status to allowed UI/API action descriptors.
 * @type {Record<string, Array<{ action: string, label: string, targetStatus: string }>>}
 */
export const OPENING_ACTIONS_BY_STATUS = {
  DRAFT: [
    { action: "publish", label: "Publish", targetStatus: "PUBLISHED" },
    { action: "archive", label: "Archive", targetStatus: "ARCHIVED" },
  ],
  PUBLISHED: [
    { action: "pause", label: "Pause", targetStatus: "PAUSED" },
    { action: "close", label: "Close", targetStatus: "CLOSED" },
  ],
  PAUSED: [
    { action: "publish", label: "Resume", targetStatus: "PUBLISHED" },
    { action: "close", label: "Close", targetStatus: "CLOSED" },
  ],
  CLOSED: [{ action: "archive", label: "Archive", targetStatus: "ARCHIVED" }],
  ARCHIVED: [],
};

export function canTransitionOpeningStatus(fromStatus, toStatus) {
  const allowed = ALLOWED_OPENING_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
}

export function getAllowedOpeningActions(status) {
  return OPENING_ACTIONS_BY_STATUS[status] || [];
}
