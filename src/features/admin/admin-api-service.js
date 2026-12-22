import { ApiError, requestJson, requestPage, sendJson } from "../../lib/api-client.js";
import { listParams, sortCapabilities } from "../../lib/pagination.js";
import { studentColumns } from "./table-columns.js";
import { safeAuditPage } from "./audit-view.js";

export async function fetchAdminAuditPage(query, signal) {
  return safeAuditPage(await requestPage("v1/admin/audit-logs", query, signal));
}

export async function fetchAdminStudentsPage(query, signal) {
  const { data } = await requestJson("v1/admin/students?" + listParams(query), { signal });
  // Student administration nests pagination alongside the students array.
  const { students, pagination } = data ?? {};
  if (
    !Array.isArray(students) ||
    !Number.isInteger(pagination?.total) ||
    pagination.total < students.length ||
    !Number.isInteger(pagination.page) ||
    pagination.page < 1 ||
    !Number.isInteger(pagination.pageSize) ||
    pagination.pageSize < 1
  )
    throw new ApiError("Unexpected student list response.", 502);
  const { page, pageSize, total } = pagination;
  return { items: students, page, pageSize, total, ...sortCapabilities(pagination, studentColumns) };
}

export async function fetchAdminStudent(profileId, signal) {
  const { data } = await requestJson("v1/admin/students/" + encodeURIComponent(profileId), { signal });
  if (!data?.student?.id) throw new ApiError("Unexpected student profile response.", 502);
  return data.student;
}

export async function correctAdminStudent(profileId, changes, signal) {
  const path = "v1/admin/students/" + encodeURIComponent(profileId);
  const { data } = await sendJson(path, "PATCH", changes, signal);
  return data.student;
}

export async function fetchAdminDashboard(signal) {
  const res = await requestJson("v1/admin/dashboard", { signal });
  return res.data;
}

export function fetchAdminCompaniesPage(query, signal) {
  return requestPage("v1/admin/companies", query, signal);
}

export async function fetchAdminCompany(id, signal) {
  const res = await requestJson(`v1/admin/companies/${id}`, { signal });
  return res.data.company;
}

export async function createAdminCompany(fields, signal) {
  const res = await sendJson("v1/admin/companies", "POST", fields, signal);
  return res.data.company;
}

export async function updateAdminCompany(id, fields, signal) {
  const res = await sendJson(`v1/admin/companies/${id}`, "PATCH", fields, signal);
  return res.data.company;
}

export async function updateAdminCompanyStatus(id, status, signal) {
  const res = await sendJson(`v1/admin/companies/${id}/status`, "PATCH", { status }, signal);
  return res.data.company;
}

export function fetchAdminOpeningsPage(query, signal) {
  return requestPage("v1/admin/openings", query, signal);
}

export async function fetchAdminOpening(id, signal) {
  const res = await requestJson(`v1/admin/openings/${id}`, { signal });
  return res.data.opening;
}

export async function createAdminOpening(fields, signal) {
  const res = await sendJson("v1/admin/openings", "POST", fields, signal);
  return res.data.opening;
}

export async function updateAdminOpening(id, fields, signal) {
  const res = await sendJson(`v1/admin/openings/${id}`, "PATCH", fields, signal);
  return res.data.opening;
}

export async function transitionAdminOpening(id, action, signal) {
  const res = await sendJson(`v1/admin/openings/${id}/${action}`, "POST", {}, signal);
  return res.data.opening;
}

export async function rankAdminOpening(id, payload = {}, signal) {
  const res = await sendJson(`v1/admin/openings/${encodeURIComponent(id)}/rank`, "POST", payload, signal);
  return res.data;
}

export function fetchAdminApplicationsPage(query, signal) {
  return requestPage("v1/admin/applications", query, signal);
}

export async function fetchAdminApplication(id, signal) {
  const res = await requestJson(`v1/admin/applications/${id}`, { signal });
  return res.data.application;
}

export async function updateAdminApplicationStatus(id, payload, signal) {
  const res = await sendJson(`v1/admin/applications/${id}/status`, "PATCH", payload, signal);
  return res.data.application;
}

export async function verifyAdminApplication(id, payload, signal) {
  const res = await sendJson(`v1/admin/applications/${id}/verify`, "POST", payload, signal);
  return res.data.application;
}

export async function bulkAdminApplicationAction(payload, signal) {
  const res = await sendJson("v1/admin/applications/bulk-action", "POST", payload, signal);
  return res.data;
}

export async function overrideAdminApplicationEligibility(id, payload, signal) {
  const res = await sendJson(
    `v1/admin/applications/${id}/eligibility-override`,
    "POST",
    payload,
    signal
  );
  return res.data.application;
}

export function fetchAdminInterviewsPage(query, signal) {
  return requestPage("v1/admin/interviews", query, signal);
}

export async function fetchAdminInterview(id, signal) {
  const res = await requestJson(`v1/admin/interviews/${id}`, { signal });
  return res.data.interview;
}

export async function createAdminInterview(payload, signal) {
  const res = await sendJson("v1/admin/interviews", "POST", payload, signal);
  return res.data.interview;
}

export async function updateAdminInterview(id, payload, signal) {
  const res = await sendJson(`v1/admin/interviews/${id}`, "PATCH", payload, signal);
  return res.data.interview;
}

export async function submitAdminInterviewFeedback(id, payload, signal) {
  const res = await sendJson(`v1/admin/interviews/${id}/feedback`, "POST", payload, signal);
  return res.data.feedback;
}

export async function fetchBranches(signal) {
  const res = await requestJson("v1/branches", { signal });
  return res.data.branches || [];
}
