import { getAllowedOpeningActions } from "../../modules/openings/openings.constants.js";
import { localPage } from "../../lib/pagination.js";
import { openingColumns } from "./table-columns.js";
import { istDay } from "./dates.js";

export const employmentTypes = [
  { value: "INTERN", label: "Internship" },
  { value: "FULL_TIME", label: "Full-time" },
  { value: "PART_TIME", label: "Part-time" },
  { value: "CONTRACT", label: "Contract" },
];
export const workModes = [
  { value: "ONSITE", label: "On-site" },
  { value: "HYBRID", label: "Hybrid" },
  { value: "REMOTE", label: "Remote" },
];

function arraysEqualSorted(a = [], b = []) {
  const left = [...new Set(a)].sort();
  const right = [...new Set(b)].sort();
  return left.length === right.length && left.every((val, idx) => val === right[idx]);
}

function previousValue(opening, key) {
  if (key === "deadline") return istDay(opening.deadline);
  if (key === "eligibleBranchIds") return opening.eligibleBranches?.map((b) => b.id) ?? [];
  return opening[key] ?? null;
}

export function openingDiff(opening, payload) {
  return Object.fromEntries(
    Object.entries(payload).filter(([key, value]) => {
      const old = previousValue(opening, key);
      return Array.isArray(value) ? !arraysEqualSorted(value, old ?? []) : value !== old;
    }),
  );
}

export function criteriaChanges(opening, diff, branches) {
  const labels = {
    minCgpa: "Minimum CGPA",
    maxBacklogs: "Maximum backlogs",
    minSemester: "Minimum semester",
    maxSemester: "Maximum semester",
    eligibleBatchYears: "Batch years",
    eligibleBranchIds: "Branches",
  };
  function format(key, value) {
    if (key === "eligibleBranchIds")
      return (
        value
          .map(
            (id) =>
              [...branches, ...(opening.eligibleBranches ?? [])].find((b) => b.id === id)?.code ?? id,
          )
          .join(", ") || "All branches"
      );
    if (Array.isArray(value)) return value.join(", ") || "All batches";
    return String(value ?? "No restriction");
  }
  return Object.entries(diff)
    .filter(([key]) => Object.hasOwn(labels, key))
    .map(([key, value]) => ({
      label: labels[key],
      before: format(key, previousValue(opening, key)),
      after: format(key, value),
    }));
}

export function sampleOpening(data, id) {
  const item = data.openings.find((row) => row.id === id);
  if (!item) return null;
  const status = item.status.toUpperCase();
  return {
    ...item,
    status,
    company: data.companies.find((company) => company.id === item.companyId),
    employmentType:
      item.employmentType ?? employmentTypes.find((type) => type.label === item.type)?.value,
    workMode: item.workMode ?? workModes.find((mode) => mode.label === item.mode)?.value,
    eligibleBranches: data.branches.filter((b) => item.eligibleBranchIds?.includes(b.id)),
    eligibleBatchYears: item.eligibleBatchYears ?? [2027, 2028],
    allowedActions: getAllowedOpeningActions(status),
    applicationsCount: data.applications.filter((app) => app.openingId === id).length,
  };
}

export function sampleOpeningFields(payload, opening) {
  return {
    ...payload,
    ...(!opening && { status: "Draft" }),
    ...(payload.employmentType && {
      type: employmentTypes.find((type) => type.value === payload.employmentType)?.label,
    }),
    ...(payload.workMode && { mode: workModes.find((mode) => mode.value === payload.workMode)?.label }),
  };
}

export function sampleOpeningsPage(data, query) {
  const { search, ...filters } = query.filters;
  const rows = data.openings
    .map((row) => sampleOpening(data, row.id))
    .filter(
      (item) =>
        Object.entries(filters).every(([key, value]) => !value || item[key] === value) &&
        (!search ||
          [item.title, item.location, item.company.name].some((text) =>
            text?.toLowerCase().includes(search.toLowerCase()),
          )),
    );
  return localPage(rows, query, openingColumns);
}
