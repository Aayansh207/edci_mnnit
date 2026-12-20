// Field names are the proposed API sort keys. Only complete local datasets use
// the optional value readers. Server pages keep the order supplied by the API.
function column(label, field, value = undefined) {
  return { label, field, value };
}

export const studentColumns = [
  column("Student", "fullName"),
  column("Branch", "branchCode", (row) => row.branch?.code),
  column("Batch", "batchYear"),
  column("Semester", "currentSemester"),
  column("Profile", "profileCompleted", (row) => (row.profileCompleted ? "Complete" : "Incomplete")),
  column("Account", "accountStatus", (row) => row.user.accountStatus),
];

export const companyColumns = [
  column("Company", "name"),
  column("Industry", "industry"),
  column("Location", "location"),
  column("Contact", "contactEmail"),
  column("Openings", "openingsCount", (row) => row.openingsCount ?? 0),
  column("Status", "status"),
];

export const openingColumns = [
  column("Title", "title"),
  column("Company", "companyName", (row) => row.company?.name),
  column("Type", "employmentType"),
  column("Work mode", "workMode"),
  column("Deadline", "deadline", (row) => Date.parse(row.deadline)),
  column("Applications", "applicationsCount", (row) => row.applicationsCount ?? 0),
  column("Status", "status"),
];

export const associatedOpeningColumns = openingColumns.filter(
  ({ field }) => field !== "companyName" && field !== "applicationsCount",
);

export const academicColumns = [
  column("Qualification", "qualification"),
  column("Institution", "institution"),
  column("Passing year", "passingYear"),
  "Score", // Percentages and CGPAs are not directly comparable.
  column("Backlogs", "backlogs"),
  column("Verification", "verificationStatus"),
];

export const applicationColumns = [
  column("Applicant", "studentName", (row) => row.name),
  column("Opening", "openingTitle", (row) => row.opening),
  column("Eligibility", "eligibilityStatus", (row) => row.eligibility),
  column("Status", "status"),
  column("Submitted", "submittedAt", (row) => Date.parse(row.date)),
];

export const interviewColumns = [
  column("Applicant", "studentName", (row) => row.application?.student?.fullName),
  column("Round", "roundNumber"),
  column("Schedule (IST)", "scheduledAt", (row) => Date.parse(row.scheduledAt)),
  column("Mode", "mode"),
  column("Status", "status"),
];

export const auditColumns = [
  column("Time (IST)", "createdAt", (row) => Date.parse(row.createdAt)),
  column("Actor", "actor"),
  column("Action", "action"),
  column("Entity", "entityType"),
];
