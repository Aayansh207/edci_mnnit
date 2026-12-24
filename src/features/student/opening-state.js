import { getApplicationStatusTone, statusLabel } from "./recruitment-utils.js";

// Student listings contain accepting openings. An existing application always wins,
// even if the deadline has since passed or the student edited their profile.
export function openingState(opening, now = Date.now()) {
  const { application, eligibility, deadline, status } = opening;
  if (application) {
    return {
      label: !application.status || application.status === "SUBMITTED" ? "Applied" : statusLabel(application.status),
      tone: getApplicationStatusTone(application.status),
      action: "application",
    };
  }

  const expired = new Date(deadline).getTime() <= now;
  if (status === "CLOSED" || expired) {
    return { label: "Closed", tone: "gray", reason: "Applications have closed." };
  }
  if (status !== "PUBLISHED" || !Number.isFinite(Date.parse(deadline)) ||
      eligibility?.isAcceptingApplications === false) {
    return { label: "Unavailable", tone: "gray", reason: "Applications are paused." };
  }
  if (eligibility?.snapshot?.student?.academicRecordId === null) {
    return { label: "Profile incomplete", tone: "amber", action: "academics" };
  }
  if (eligibility?.status === "INELIGIBLE") {
    return { label: "Unavailable", tone: "gray",
      reason: eligibility.reasons?.[0] || "Check the course, batch and grade requirements." };
  }
  if (!["ELIGIBLE", "NEEDS_REVIEW"].includes(eligibility?.status)) {
    return { label: "Check details", tone: "amber", reason: "Refresh to check if you can apply." };
  }
  return { label: "Open", tone: "green", action: "apply" };
}
