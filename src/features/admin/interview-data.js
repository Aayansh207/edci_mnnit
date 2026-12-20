import { ApiError } from "../../lib/api-client.js";
import { isHttpsMeetingLink } from "../../modules/interviews/interviews.constants.js";

export function activeInterview(item) {
  return ["SCHEDULED", "RESCHEDULED"].includes(item.status);
}

function invalid(field, message) {
  throw new ApiError("Check the schedule.", 422, { [field]: message });
}

export function buildInterviewPayload(fields, applicationId, now = Date.now()) {
  const start = Date.parse(fields.scheduledAt + "+05:30");
  const end = fields.endAt ? Date.parse(fields.endAt + "+05:30") : null;
  if (!Number.isFinite(start) || start <= now)
    invalid("scheduledAt", "Choose a future date and time in IST.");
  if (end !== null && (!Number.isFinite(end) || end <= start))
    invalid("endAt", "End time must be after the start time.");
  const online = fields.mode === "ONLINE";
  const location = fields.locationValue?.trim();
  if (online && !isHttpsMeetingLink(location))
    invalid("locationValue", "Enter a valid HTTPS meeting link.");
  if (!online && !location) invalid("locationValue", "Enter an interview venue.");
  return {
    ...(applicationId && { applicationId }),
    ...(fields.roundNumber && { roundNumber: Number(fields.roundNumber) }),
    title: fields.title,
    scheduledAt: new Date(start).toISOString(),
    endAt: end === null ? null : new Date(end).toISOString(),
    mode: fields.mode,
    venue: online ? null : location,
    meetingLink: online ? location : null,
    instructions: fields.instructions || null,
  };
}
