import { localPage } from "../../lib/pagination.js";
import { interviewColumns } from "./table-columns.js";
import { ApiError } from "../../lib/api-client.js";
import { createInterviewFeedbackSchema } from "../../modules/interviews/interviews.validation.js";
import { activeInterview } from "./interview-data.js";
import { istDay } from "./dates.js";
import { permissionsFor } from "./permissions.js";

const schedulable = ["Shortlisted", "Interview", "Interview completed"];
const matches = (values, search) =>
  !search || values.some((value) => value?.toLowerCase().includes(search.toLowerCase()));

function candidate(app) {
  return {
    id: app.id,
    status: app.status,
    openingId: app.openingId,
    student: { fullName: app.name, enrollmentNumber: app.enrollment },
    opening: { title: app.opening, company: { name: app.company } },
  };
}

export function sampleCandidates(rows, query) {
  const selected = rows.filter(
    (app) =>
      (!query.filters.schedulable || schedulable.includes(app.status)) &&
      matches([app.name, app.opening, app.enrollment], query.filters.search),
  );
  return localPage(selected.map(candidate), query);
}

// Keep rounds saved by the original local-time preview readable after upgrading.
function normalize(row) {
  if (row.scheduledAt) return row;
  const online = row.mode === "Online";
  return {
    id: row.id,
    applicationId: row.applicationId,
    roundNumber: 1,
    title: row.round,
    status: row.status.toUpperCase(),
    scheduledAt: new Date(row.time + "+05:30").toISOString(),
    endAt: null,
    mode: online ? "ONLINE" : "OFFLINE",
    venue: online ? null : row.venue,
    meetingLink: online ? row.venue : null,
    instructions: row.instructions,
    feedbacks: row.feedback ? [{ id: row.id, feedback: row.feedback }] : [],
  };
}

export function presentInterviews(rows, applications) {
  const byId = new Map(applications.map((app) => [app.id, candidate(app)]));
  return rows.map((row) => ({ ...normalize(row), application: byId.get(row.applicationId) }));
}

export function sampleSchedule(rows, query) {
  const { status, search, applicationId, openingId } = query.filters;
  const filtered = rows.filter(
    (row) =>
      (!status || row.status === status) &&
      (!applicationId || row.applicationId === applicationId) &&
      (!openingId || row.application.openingId === openingId) &&
      matches([row.title, row.application.student.fullName, row.application.opening.title], search),
  );
  const sort = query.sort ?? { field: "scheduledAt", direction: "asc" };
  return localPage(filtered, { ...query, sort }, interviewColumns);
}

export function changeInterview(records, { id, fields, role, type }) {
  const rows = records.interviews.map(normalize);
  const current = rows.find((row) => row.id === id);
  if (id && !current) throw new ApiError("Round unavailable.", 404);
  if (type === "interviewFeedback") {
    if (!permissionsFor(role).feedback) throw new ApiError("Access restricted.", 403);
    if (!current || current.status === "CANCELLED")
      throw new ApiError("Cannot record feedback for this round.", 409);
    const entry = {
      ...createInterviewFeedbackSchema.parse(fields),
      id: crypto.randomUUID(),
      submittedBy: { email: "manager@example.com" },
    };
    const interviews = rows.map((row) =>
      row.id === id ? { ...row, feedbacks: [entry, ...(row.feedbacks ?? [])] } : row,
    );
    return { next: { ...records, interviews } };
  }
  if (current && !activeInterview(current)) throw new ApiError("This round has already closed.", 409);
  const applicationId = current?.applicationId ?? fields.applicationId;
  const siblings = rows.filter((row) => row.applicationId === applicationId && row.id !== id);
  const roundNumber =
    fields.roundNumber ??
    current?.roundNumber ??
    Math.max(0, ...siblings.map((row) => row.roundNumber)) + 1;
  if (roundNumber > 20 || siblings.some((row) => row.roundNumber === roundNumber))
    throw new ApiError("Choose an unused round number from 1 to 20.", 409);
  const rescheduled =
    current &&
    ["scheduledAt", "endAt", "mode", "meetingLink", "venue"].some(
      (key) => fields[key] !== undefined && current[key] !== fields[key],
    );
  const status = fields.status ?? (rescheduled ? "RESCHEDULED" : (current?.status ?? "SCHEDULED"));
  const record = { ...current, ...fields, id: id || crypto.randomUUID(), roundNumber, status };
  const interviews = id ? rows.map((row) => (row.id === id ? record : row)) : [record, ...rows];
  const applications = records.applications.map((app) => {
    if (app.id !== applicationId || !schedulable.includes(app.status)) return app;
    const nextStatus =
      activeInterview(record) || siblings.some(activeInterview)
        ? "Interview"
        : status === "COMPLETED" || siblings.some((row) => row.status === "COMPLETED")
          ? "Interview completed"
          : "Shortlisted";
    if (app.status === nextStatus) return app;
    return {
      ...app,
      status: nextStatus,
      history: [...app.history, { status: nextStatus, date: istDay() }],
    };
  });
  return { next: { ...records, interviews, applications }, record };
}
