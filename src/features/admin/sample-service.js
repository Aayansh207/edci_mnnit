import { changeInterview, presentInterviews } from "./sample-interviews.js";
import { permissionsFor } from "./permissions.js";
import { sampleCompanies } from "./company-data.js";
import { sampleData, withSampleProfiles } from "./sample-data.js";
import { availableActions, reviewBatch } from "./sample-review.js";
import { istDay, localDate } from "./dates.js";
import { ApiError } from "../../lib/api-client.js";
import { correctSampleStudent } from "./sample-students.js";

const sampleActions = {
  Draft: { Publish: "Published", Archive: "Archived" },
  Published: { Pause: "Paused", Close: "Closed" },
  Paused: { Resume: "Published", Close: "Closed" },
  Closed: { Archive: "Archived" },
  Archived: {},
};

function present(records) {
  const companies = new Map(records.companies.map((company) => [company.id, company]));
  const openings = records.openings.map((opening) => ({
    ...opening,
    company: companies.get(opening.companyId).name,
    allowedActions: Object.entries(sampleActions[opening.status]).map(([label, status]) => ({
      label,
      status,
    })),
  }));
  const byOpening = new Map(openings.map((opening) => [opening.id, opening]));
  const applications = records.applications.map((app) => {
    const opening = byOpening.get(app.openingId);
    return {
      ...app,
      company: opening.company,
      opening: opening.title,
      allowedActions: availableActions(app),
    };
  });
  return {
    ...records,
    companies: sampleCompanies(records.companies, openings),
    openings,
    applications,
    interviews: presentInterviews(records.interviews, applications),
    openingStatuses: Object.keys(sampleActions),
  };
}

function changeRecord(records, { section, id, fields }) {
  const rows = records[section];
  const current = rows.find((row) => row.id === id);
  if (id && !current) throw new ApiError("Record unavailable. Reload and try again.", 404);
  const record = { ...current, ...fields, id: id || crypto.randomUUID() };
  if (
    section === "companies" &&
    rows.some((company) => company.id !== id && company.name.toLowerCase() === record.name.toLowerCase())
  ) {
    throw new ApiError("A company with this name already exists.", 422, {
      name: "Choose a different company name.",
    });
  }
  if (section === "openings" && record.status === "Published") {
    const company = records.companies.find((item) => item.id === record.companyId);
    if (!company?.active || record.deadline < istDay())
      throw new ApiError("Check that the company is active and the deadline has not passed.", 422);
  }
  const updated = id ? rows.map((row) => (row.id === id ? record : row)) : [record, ...rows];
  return { next: { ...records, [section]: updated }, record };
}

function applyChange(records, command) {
  if (command.type === "reset") return { next: sampleData() };
  if (["schedule", "interviewFeedback"].includes(command.type)) return changeInterview(records, command);
  if (command.type === "correctStudent") return correctSampleStudent(records, command);
  if (command.type === "override") {
    const eligibility = { ELIGIBLE: "Eligible", INELIGIBLE: "Ineligible", NEEDS_REVIEW: "Pending" }[
      command.eligibilityStatus
    ];
    if (!permissionsFor(command.role).finalSelection) throw new ApiError("Access restricted.", 403);
    const reason = command.reason.trim();
    if (!eligibility || reason.length < 3 || reason.length > 2000)
      throw new ApiError("Check the override reason and status.", 422);
    const time = new Date().toISOString();
    const applications = records.applications.map((app) =>
      app.id === command.id
        ? {
            ...app,
            eligibility,
            reason: "Eligibility changed by staff.",
            overrides: [...(app.overrides ?? []), { time, reason, eligibility }],
          }
        : app,
    );
    return { next: { ...records, applications } };
  }
  if (command.type === "review") {
    const { updated, results } = reviewBatch(
      records.applications,
      command.ids,
      command.action,
      localDate(new Date()),
      command.remarks,
    );
    const count = results.filter((row) => !row.failure).length;
    return {
      next: { ...records, applications: updated },
      results,
      notice: count + " of " + results.length + " updated.",
    };
  }
  return changeRecord(records, command);
}

// Only synthetic records go through this tab-local adapter.
export function createSampleService(accountId, storage = undefined) {
  const key = "edci:sample:v1:" + accountId;
  let records;
  return {
    load() {
      const saved = (storage ?? sessionStorage).getItem(key);
      records = saved ? withSampleProfiles(JSON.parse(saved)) : sampleData();
      if (!Array.isArray(records.interviews)) throw new Error("Invalid interviews");
      return present(records);
    },
    mutate(command) {
      const { next, ...result } = applyChange(records, command);
      const data = present(next);
      (storage ?? sessionStorage).setItem(key, JSON.stringify(next));
      records = next;
      return { notice: undefined, ...result, data };
    },
  };
}
