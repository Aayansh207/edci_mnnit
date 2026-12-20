import { formatIstDateTime } from "@/features/student/recruitment-utils";

export const NOTIFICATIONS_UPDATED_EVENT = "edci:notifications-updated";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidEntityId(value) {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

/**
 * Resolves a safe internal student portal link for a notification, or null
 * when the entity type/id cannot be mapped to a valid student route.
 */
export function getNotificationHref(notification) {
  if (!notification) return null;
  const entityType = String(notification.entityType || "").toUpperCase();
  const entityId =
    typeof notification.entityId === "string" ? notification.entityId.trim() : "";
  const type = String(notification.type || "").toUpperCase();

  if (entityType === "OPENING" && isValidEntityId(entityId)) {
    return `/student/openings/${entityId}`;
  }
  if (entityType === "APPLICATION" && isValidEntityId(entityId)) {
    return `/student/applications/${entityId}`;
  }
  if (
    entityType === "INTERVIEW" ||
    type === "INTERVIEW_SCHEDULED" ||
    type === "INTERVIEW_RESCHEDULED" ||
    type === "INTERVIEW_CANCELLED"
  ) {
    return "/student/interviews";
  }
  if (entityType === "STUDENT_PROFILE") {
    return "/student/profile";
  }
  if (type === "OPENING_PUBLISHED") {
    return "/student/openings";
  }
  if (
    type === "APPLICATION_SUBMITTED" ||
    type === "APPLICATION_VERIFIED" ||
    type === "APPLICATION_SHORTLISTED" ||
    type === "APPLICATION_REJECTED" ||
    type === "DECISION_UPDATED"
  ) {
    return "/student/applications";
  }
  return null;
}

export function getNotificationLinkLabel(notification) {
  const href = getNotificationHref(notification);
  if (!href) return null;
  if (href.startsWith("/student/openings/")) return "View opening";
  if (href === "/student/openings") return "Browse openings";
  if (href.startsWith("/student/applications/")) return "View application";
  if (href === "/student/applications") return "View applications";
  if (href === "/student/interviews") return "View interviews";
  if (href === "/student/profile") return "View profile";
  return "Open";
}

export function getNotificationTone(type) {
  switch (type) {
    case "APPLICATION_SHORTLISTED":
    case "APPLICATION_VERIFIED":
    case "DECISION_UPDATED":
      return "green";
    case "APPLICATION_REJECTED":
    case "INTERVIEW_CANCELLED":
      return "red";
    case "INTERVIEW_SCHEDULED":
    case "INTERVIEW_RESCHEDULED":
      return "amber";
    case "OPENING_PUBLISHED":
    case "APPLICATION_SUBMITTED":
      return "blue";
    default:
      return "gray";
  }
}

export function getNotificationTypeLabel(type) {
  if (!type) return "Update";
  return String(type)
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function formatNotificationTimestamp(value) {
  return formatIstDateTime(value);
}

export function dispatchNotificationsUpdated(unreadCount) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(NOTIFICATIONS_UPDATED_EVENT, {
      detail: { unreadCount },
    })
  );
}
