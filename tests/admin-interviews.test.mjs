import assert from "node:assert/strict";
import test from "node:test";
import { createSampleService } from "../src/features/admin/sample-service.js";
import { istInput } from "../src/features/admin/dates.js";
import { buildInterviewPayload } from "../src/features/admin/interview-data.js";
import { sampleCandidates, sampleSchedule } from "../src/features/admin/sample-interviews.js";

const fields = {
  scheduledAt: "2035-01-02T00:15",
  endAt: "2035-01-02T01:00",
  title: "Technical",
  mode: "ONLINE",
  locationValue: "https://example.com/meeting",
};
test("IST times round trip through UTC across midnight and reject invalid ranges and links", () => {
  const round = buildInterviewPayload(fields, "a", 0);
  assert.equal(round.scheduledAt, "2035-01-01T18:45:00.000Z");
  assert.equal(istInput(round.scheduledAt), fields.scheduledAt);
  assert.equal(round.venue, null);
  assert.throws(() => buildInterviewPayload({ ...fields, endAt: fields.scheduledAt }, "a", 0), {
    status: 422,
  });
  assert.throws(
    () => buildInterviewPayload({ ...fields, locationValue: "http://example.com" }, "a", 0),
    { status: 422 },
  );
  assert.throws(() => buildInterviewPayload(fields, "a", Date.parse(round.scheduledAt)), {
    status: 422,
  });
});
test("sample scheduling, filtering, mode changes, zero feedback ratings and terminal states", () => {
  const service = createSampleService("demo", { getItem: () => null, setItem: () => {} });
  const data = service.load();
  assert.ok(
    sampleCandidates(data.applications, { page: 2, pageSize: 2, filters: { schedulable: "true" } }).items
      .length,
  );
  const applicationId = data.applications[2].id;
  const result = service.mutate({
    type: "schedule",
    role: "HR",
    fields: buildInterviewPayload(fields, applicationId, 0),
  });
  const id = result.record.id;
  const changed = service.mutate({
    id,
    type: "schedule",
    role: "HR",
    fields: buildInterviewPayload({ ...fields, mode: "OFFLINE", locationValue: "Hall A" }, "", 0),
  });
  assert.equal(changed.record.meetingLink, null);
  assert.equal(
    sampleSchedule(changed.data.interviews, {
      filters: { applicationId, status: "RESCHEDULED", search: "Tech" },
    }).total,
    1,
  );
  const feedback = { type: "interviewFeedback", id, fields: { feedback: "Good", rating: 0 } };
  assert.throws(() => service.mutate({ ...feedback, role: "HR" }), { status: 403 });
  assert.equal(
    service.mutate({ ...feedback, role: "ADMIN" }).data.interviews.find((r) => r.id === id).feedbacks[0]
      .rating,
    0,
  );
  const cancel = { type: "schedule", role: "HR", id, fields: { status: "CANCELLED" } };
  assert.equal(service.mutate(cancel).data.applications[2].status, "Shortlisted");
  assert.throws(() => service.mutate(cancel), { status: 409 });
  assert.throws(() => service.mutate({ ...feedback, role: "ADMIN" }), { status: 409 });
});
