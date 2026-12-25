import { ACADEMICS_PATH } from "./navigation.js";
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

  const closesAt = Date.parse(deadline);
  if (status === "CLOSED" || closesAt <= now) {
    return { label: "Closed", tone: "gray", reason: "Applications have closed." };
  }
  if (status !== "PUBLISHED" || !Number.isFinite(closesAt) ||
      eligibility?.isAcceptingApplications === false) {
    return { label: "Unavailable", tone: "gray", reason: "Applications are paused." };
  }
  if (eligibility?.status === "INELIGIBLE") {
    return { label: "Unavailable", tone: "gray",
      reason: eligibility.reasons?.[0] || "Check the course, batch and grade requirements." };
  }
  if (eligibility?.snapshot?.student?.academicRecordId === null) {
    return { label: "Profile incomplete", tone: "amber", action: "academics" };
  }
  if (!["ELIGIBLE", "NEEDS_REVIEW"].includes(eligibility?.status)) {
    return { label: "Check details", tone: "amber", reason: "Refresh to check if you can apply." };
  }
  return { label: "Open", tone: "green", action: "apply" };
}

// A missing confirmation can mean the server saved the application before
// the response was lost. Check the record before offering another submission.
export function applicationIssue(error) {
  const applications = { href: "/student/applications", label: "View applications" };
  if (!error?.status || error.status < 400 || error.status >= 500) {
    return {
      message: "We couldn't confirm your submission. Check your applications before trying again.",
      ...applications,
    };
  }
  const { fields = {}, message } = error;
  if (error.code === "ELIGIBILITY_NOT_MET") {
    return { message: fields._form || message, href: "/student/profile", label: "Review profile" };
  }
  if (fields.academics) {
    return {
      message: "Add your academic records before applying.",
      href: ACADEMICS_PATH,
      label: "Add academics",
    };
  }
  if (error.details?.profileRequired || ["fullName", "enrollmentNumber", "phone", "branchId", "batchYear", "currentSemester"]
    .some((field) => fields[field])) {
    return { message, href: "/student/profile", label: "Complete profile" };
  }
  if (error.status === 409) return { message, ...applications };
  return { message: fields.resumeId || message };
}
