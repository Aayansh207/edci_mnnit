export const IST_TIMEZONE = "Asia/Kolkata";

export function formatEnumLabel(value, fallback = "—") {
  if (!value) return fallback;
  return String(value).replaceAll("_", " ");
}

export function statusLabel(value) {
  const label = formatEnumLabel(value).toLowerCase();
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function getEligibilityTone(status) {
  if (status === "ELIGIBLE") return "green";
  if (status === "NEEDS_REVIEW") return "amber";
  return "red";
}

export function getApplicationStatusTone(status) {
  if (status === "REJECTED" || status === "WITHDRAWN" || status === "NOT_SELECTED") {
    return "gray";
  }
  if (status === "SELECTED" || status === "OFFERED" || status === "HIRED") {
    return "green";
  }
  if (status === "SHORTLISTED" || status === "INTERVIEW_SCHEDULED") {
    return "amber";
  }
  return "blue";
}

export function getInterviewStatusTone(status) {
  if (status === "COMPLETED") return "green";
  if (status === "CANCELLED") return "gray";
  return "blue";
}

export function formatIstDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: IST_TIMEZONE,
  }).format(date);
}

export function formatIstDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: IST_TIMEZONE,
  }).format(date)} IST`;
}

export function formatIstTimeRange(startAt, endAt) {
  if (!startAt) return "—";
  const start = new Date(startAt);
  if (Number.isNaN(start.getTime())) return "—";

  const datePart = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: IST_TIMEZONE,
  }).format(start);

  const timeFmt = new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: IST_TIMEZONE,
  });

  if (!endAt) {
    return `${datePart}, ${timeFmt.format(start)} IST`;
  }

  const end = new Date(endAt);
  if (Number.isNaN(end.getTime())) {
    return `${datePart}, ${timeFmt.format(start)} IST`;
  }

  return `${datePart}, ${timeFmt.format(start)} – ${timeFmt.format(end)} IST`;
}

export function getReadyResumes(resumes) {
  if (!Array.isArray(resumes)) return [];
  return resumes.filter((item) => !item.status || item.status === "READY");
}

export function pickDefaultResumeId(resumes) {
  const ready = getReadyResumes(resumes);
  if (ready.length === 0) return "";
  const preferred = ready.find((item) => item.isDefault) || ready[0];
  return preferred?.id || "";
}

export function isSafeMeetingLink(value) {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function isActiveInterview(interview) {
  if (!interview) return false;
  return interview.status !== "CANCELLED" && interview.status !== "COMPLETED";
}

export function canJoinInterview(interview) {
  if (!interview) return false;
  if (interview.mode !== "ONLINE") return false;
  if (!isActiveInterview(interview)) return false;
  return isSafeMeetingLink(interview.meetingLink);
}
