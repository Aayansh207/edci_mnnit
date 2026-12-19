"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdmin } from "./workspace";
import { Action, Badge, DataTable, Field } from "@/components/shared/recruitment-ui";
import { ErrorNotice, LoadingRecords } from "@/components/shared/request-states";
import { Details, ConfirmAction, RecordForm, Missing, useSaveRecord } from "./records";
import { PaginatedSearchSelect } from "./paginated-select";
import {
  createAdminInterview,
  fetchAdminApplicationsPage,
  fetchAdminInterview,
  fetchAdminInterviewsPage,
  submitAdminInterviewFeedback,
  updateAdminInterview,
} from "./admin-api-service";
import {
  INTERVIEW_RECOMMENDATIONS,
  isHttpsMeetingLink,
} from "@/modules/interviews/interviews.constants";

function PreviewInterview({ interview }) {
  const { data, base, permissions } = useAdmin();
  const [editing, setEditing] = useState(!interview);
  const [mode, setMode] = useState(interview?.mode || "In person");
  const [feedback, setFeedback] = useState(false);
  const save = useSaveRecord("interviews", interview);
  const canReadFeedback = permissions.feedback;
  const candidates = data.applications.filter(
    (app) => app.status === "Interview" || app.id === interview?.applicationId
  );
  const candidate = candidates.find((app) => app.id === interview?.applicationId);
  if (editing)
    return (
      <RecordForm
        title={interview ? "Edit or reschedule interview" : "Schedule interview"}
        cancel={
          interview
            ? () => {
                setEditing(false);
                setMode(interview.mode);
              }
            : null
        }
        onSave={async (fields) => {
          if (!Number.isFinite(Date.parse(fields.time)) || Date.parse(fields.time) <= Date.now())
            return "Choose a future date and time.";
          if (
            mode === "Online" &&
            (!URL.canParse(fields.venue) || new URL(fields.venue).protocol !== "https:")
          )
            return "Enter an HTTPS meeting link.";
          if ((await save({ ...fields, status: "Scheduled" }, "Interview scheduled.")) && interview)
            setEditing(false);
        }}
      >
        {interview ? (
          <p>{candidate.name}</p>
        ) : (
          <Field
            label="Applicant"
            name="applicationId"
            required
            options={[
              { value: "", label: "Select an applicant" },
              ...candidates.map((app) => ({
                value: app.id,
                label: app.name + " · " + app.opening,
              })),
            ]}
          />
        )}
        {!candidates.length && <p>Move an application to the interview stage first.</p>}
        <Field label="Round" name="round" defaultValue={interview?.round} required />
        <Field
          label="Local date and time"
          type="datetime-local"
          name="time"
          defaultValue={interview?.time}
          required
        />
        <Field
          label="Mode"
          options={["In person", "Online"]}
          name="mode"
          value={mode}
          onChange={(e) => setMode(e.target.value)}
        />
        <Field
          key={mode}
          label={mode === "Online" ? "Meeting link" : "Venue"}
          type={mode === "Online" ? "url" : "text"}
          name="venue"
          defaultValue={interview?.mode === mode ? interview.venue : ""}
          required
        />
        <Field
          label="Instructions"
          multiline
          name="instructions"
          defaultValue={interview?.instructions}
        />
      </RecordForm>
    );
  if (feedback && canReadFeedback)
    return (
      <RecordForm
        title="Internal feedback"
        cancel={() => setFeedback(false)}
        onSave={async (fields) => {
          if (await save(fields, "Feedback saved.")) setFeedback(false);
        }}
      >
        <Field label="Feedback" name="feedback" multiline required defaultValue={interview.feedback} />
      </RecordForm>
    );
  return (
    <Details
      title={candidate.name}
      back={base + "/interviews"}
      fields={{
        Round: interview.round,
        Status: interview.status,
        Time: new Date(interview.time).toLocaleString("en-IN"),
        Mode: interview.mode,
        [interview.mode === "Online" ? "Meeting link" : "Venue"]:
          interview.mode === "Online" && /^https:\/\//i.test(interview.venue) ? (
            <a href={interview.venue} target="_blank" rel="noreferrer" className="text-link">
              {interview.venue}
            </a>
          ) : (
            interview.venue
          ),
        Instructions: interview.instructions || "None",
        ...(canReadFeedback && interview.status === "Completed"
          ? { "Internal feedback": interview.feedback || "No feedback recorded" }
          : {}),
      }}
    >
      {interview.status === "Scheduled" && (
        <>
          <Action onClick={() => setEditing(true)}>Edit or reschedule</Action>
          <ConfirmAction
            label="Cancel interview"
            subject={"for " + candidate.name}
            confirm={() => save({ status: "Cancelled" }, "Interview cancelled.")}
          />
          <ConfirmAction
            label="Complete interview"
            subject={"for " + candidate.name}
            confirm={() => save({ status: "Completed" }, "Interview completed.")}
          />
        </>
      )}
      {canReadFeedback && interview.status === "Completed" && (
        <Action onClick={() => setFeedback(true)}>Record feedback</Action>
      )}
    </Details>
  );
}

function PreviewInterviews({ params }) {
  const { data, base } = useAdmin();
  const id = params?.id;
  if (id) {
    const interview = data.interviews.find((item) => item.id === id);
    if (!interview && id !== "new") return <Missing section="interviews" />;
    return <PreviewInterview key={id} interview={interview} />;
  }
  const rows = [...data.interviews].sort((a, b) => a.time.localeCompare(b.time));
  return (
    <>
      <div className="heading">
        <h1>Interviews</h1>
        <Link className="create" href={base + "/interviews/new"}>
          Schedule interview
        </Link>
      </div>
      <section className="panel">
        <DataTable
          headers={["Applicant", "Round", "Local time", "Mode", "Status"]}
          rows={rows}
          renderRow={(row) => (
            <>
              <td>
                <Link className="text-link" href={base + "/interviews/" + row.id}>
                  {data.applications.find((app) => app.id === row.applicationId)?.name}
                </Link>
              </td>
              <td>{row.round}</td>
              <td>{new Date(row.time).toLocaleString("en-IN")}</td>
              <td>{row.mode}</td>
              <td>
                <Badge
                  tone={
                    row.status === "Completed" ? "green" : row.status === "Cancelled" ? "gray" : "blue"
                  }
                >
                  {row.status}
                </Badge>
              </td>
            </>
          )}
        />
      </section>
    </>
  );
}

function toLocalInputValue(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function LiveInterviewDetail({ id }) {
  const { base, permissions, setSaving, notify, fail } = useAdmin();
  const router = useRouter();
  const isNew = id === "new";
  const [interview, setInterview] = useState(null);
  const [selectedApplicationId, setSelectedApplicationId] = useState("");
  const [selectedApplicationLabel, setSelectedApplicationLabel] = useState("");
  const [editing, setEditing] = useState(isNew);
  const [mode, setMode] = useState("OFFLINE");
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [loading, setLoading] = useState(!isNew);
  const [error, setError] = useState("");

  const canReadFeedback = permissions.feedback;

  const fetchSchedulableCandidates = useCallback(
    ({ page, pageSize, search }, signal) =>
      fetchAdminApplicationsPage(
        { page, pageSize, filters: { schedulable: "true", search } },
        signal
      ),
    []
  );

  const load = useCallback(
    async (signal) => {
      if (isNew) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError("");
      try {
        const item = await fetchAdminInterview(id, signal);
        setInterview(item);
        setMode(item.mode);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setError(err?.message || "Could not load interview.");
      } finally {
        setLoading(false);
      }
    },
    [id, isNew]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (loading) return <LoadingRecords />;
  if (error) return <ErrorNotice retry={() => load()}>{error}</ErrorNotice>;
  if (!isNew && !interview) return <Missing section="interviews" />;

  if (editing) {
    return (
      <RecordForm
        title={interview ? "Edit or reschedule interview" : "Schedule interview"}
        cancel={
          interview
            ? () => {
                setEditing(false);
                setMode(interview.mode);
              }
            : null
        }
        onSave={async (fields) => {
          if (!interview && !selectedApplicationId) {
            return "Select a shortlisted applicant.";
          }
          const scheduledDate = new Date(fields.scheduledAt);
          if (!Number.isFinite(scheduledDate.getTime()) || scheduledDate <= new Date()) {
            return "Choose a future date and time.";
          }
          const endDate = fields.endAt ? new Date(fields.endAt) : null;
          if (endDate && (!Number.isFinite(endDate.getTime()) || endDate <= scheduledDate)) {
            return "End time must be after scheduled start time.";
          }
          if (mode === "ONLINE" && !isHttpsMeetingLink(fields.locationValue || "")) {
            return "Enter a valid HTTPS meeting link.";
          }
          if (mode === "OFFLINE" && !(fields.locationValue || "").trim()) {
            return "Enter an interview venue.";
          }

          const payload = {
            ...(interview ? {} : { applicationId: selectedApplicationId }),
            ...(fields.roundNumber ? { roundNumber: Number(fields.roundNumber) } : {}),
            title: fields.title,
            scheduledAt: scheduledDate.toISOString(),
            endAt: endDate ? endDate.toISOString() : null,
            mode,
            venue: mode === "OFFLINE" ? fields.locationValue : null,
            meetingLink: mode === "ONLINE" ? fields.locationValue : null,
            instructions: fields.instructions || null,
          };

          setSaving(true);
          try {
            if (interview) {
              const updated = await updateAdminInterview(interview.id, payload);
              setInterview(updated);
              setEditing(false);
              notify("Interview updated.");
            } else {
              const created = await createAdminInterview(payload);
              notify("Interview scheduled.");
              router.replace(base + "/interviews/" + created.id);
            }
          } catch (err) {
            fail(err?.message || "Unable to save interview.");
            return err?.message || "Unable to save interview.";
          } finally {
            setSaving(false);
          }
          return "";
        }}
      >
        {interview ? (
          <p className="font-medium">
            {interview.application?.student?.fullName} · {interview.application?.opening?.title}
          </p>
        ) : (
          <PaginatedSearchSelect
            label="Applicant (shortlisted or in interview)"
            name="applicationId"
            required
            value={selectedApplicationId}
            selectedLabel={selectedApplicationLabel}
            fetchPage={fetchSchedulableCandidates}
            getOptionLabel={(app) => `${app.student?.fullName || "Applicant"} · ${app.opening?.title || ""}`}
            getOptionMeta={(app) =>
              [app.opening?.company?.name, app.student?.enrollmentNumber, app.status.replaceAll("_", " ")]
                .filter(Boolean)
                .join(" · ")
            }
            placeholder="Search by student name, enrollment or opening"
            emptyText="No shortlisted candidates match your search."
            onChange={(nextId, item) => {
              setSelectedApplicationId(nextId);
              setSelectedApplicationLabel(
                item ? `${item.student?.fullName || "Applicant"} · ${item.opening?.title || ""}` : ""
              );
            }}
          />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Round title"
            name="title"
            defaultValue={interview?.title || ""}
            required
          />
          <Field
            label="Round number"
            name="roundNumber"
            type="number"
            min={1}
            defaultValue={interview?.roundNumber ?? ""}
          />
          <Field
            label="Start date and time (local)"
            type="datetime-local"
            name="scheduledAt"
            defaultValue={toLocalInputValue(interview?.scheduledAt)}
            required
          />
          <Field
            label="End date and time (optional)"
            type="datetime-local"
            name="endAt"
            defaultValue={toLocalInputValue(interview?.endAt)}
          />
        </div>
        <Field
          label="Mode"
          options={[
            { value: "OFFLINE", label: "In person" },
            { value: "ONLINE", label: "Online" },
          ]}
          name="mode"
          value={mode}
          onChange={(e) => setMode(e.target.value)}
        />
        <Field
          key={mode}
          label={mode === "ONLINE" ? "Meeting link (HTTPS)" : "Venue"}
          type={mode === "ONLINE" ? "url" : "text"}
          name="locationValue"
          defaultValue={
            interview?.mode === mode
              ? mode === "ONLINE"
                ? interview.meetingLink || ""
                : interview.venue || ""
              : ""
          }
          required
        />
        <Field
          label="Instructions"
          multiline
          name="instructions"
          defaultValue={interview?.instructions || ""}
        />
      </RecordForm>
    );
  }

  if (feedbackOpen && canReadFeedback) {
    return (
      <RecordForm
        title="Internal interview feedback"
        cancel={() => setFeedbackOpen(false)}
        onSave={async (fields) => {
          setSaving(true);
          try {
            await submitAdminInterviewFeedback(interview.id, {
              rating: fields.rating === "" ? null : Number(fields.rating),
              recommendation: fields.recommendation || null,
              feedback: fields.feedback,
            });
            const refreshed = await fetchAdminInterview(interview.id);
            setInterview(refreshed);
            setFeedbackOpen(false);
            notify("Internal feedback recorded.");
          } catch (err) {
            fail(err?.message || "Unable to save feedback.");
            return err?.message || "Unable to save feedback.";
          } finally {
            setSaving(false);
          }
          return "";
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Rating (0 - 10)" name="rating" type="number" step="0.5" min={0} max={10} />
          <Field
            label="Recommendation"
            name="recommendation"
            options={[
              { value: "", label: "Select recommendation" },
              ...INTERVIEW_RECOMMENDATIONS.map((item) => ({
                value: item,
                label: item.replaceAll("_", " "),
              })),
            ]}
          />
        </div>
        <Field label="Internal feedback" name="feedback" multiline rows={4} required />
      </RecordForm>
    );
  }

  const isActive = interview.status === "SCHEDULED" || interview.status === "RESCHEDULED";

  return (
    <div className="space-y-6">
      <Details
        title={interview.application?.student?.fullName || interview.title}
        back={base + "/interviews"}
        fields={{
          Opening: `${interview.application?.opening?.title || "—"} (${interview.application?.opening?.company?.name || "—"})`,
          Round: `Round ${interview.roundNumber} · ${interview.title}`,
          Status: interview.status,
          "Scheduled time": new Date(interview.scheduledAt).toLocaleString("en-IN"),
          ...(interview.endAt
            ? { "End time": new Date(interview.endAt).toLocaleString("en-IN") }
            : {}),
          Mode: interview.mode,
          [interview.mode === "ONLINE" ? "Meeting link" : "Venue"]:
            interview.mode === "ONLINE" && interview.meetingLink ? (
              <a
                href={interview.meetingLink}
                target="_blank"
                rel="noreferrer"
                className="text-link"
              >
                {interview.meetingLink}
              </a>
            ) : (
              interview.venue || "—"
            ),
          Instructions: interview.instructions || "None",
        }}
      >
        {isActive && (
          <>
            <Action onClick={() => setEditing(true)}>Edit or reschedule</Action>
            <ConfirmAction
              label="Cancel interview"
              subject={`for ${interview.application?.student?.fullName || "applicant"}`}
              confirm={async () => {
                setSaving(true);
                try {
                  const updated = await updateAdminInterview(interview.id, { status: "CANCELLED" });
                  setInterview(updated);
                  notify("Interview cancelled.");
                } catch (err) {
                  fail(err?.message || "Could not cancel interview.");
                } finally {
                  setSaving(false);
                }
              }}
            />
            <ConfirmAction
              label="Complete interview"
              subject={`for ${interview.application?.student?.fullName || "applicant"}`}
              confirm={async () => {
                setSaving(true);
                try {
                  const updated = await updateAdminInterview(interview.id, { status: "COMPLETED" });
                  setInterview(updated);
                  notify("Interview marked completed.");
                } catch (err) {
                  fail(err?.message || "Could not complete interview.");
                } finally {
                  setSaving(false);
                }
              }}
            />
          </>
        )}
        {canReadFeedback && interview.status !== "CANCELLED" && (
          <Action onClick={() => setFeedbackOpen(true)}>Record feedback</Action>
        )}
      </Details>

      {canReadFeedback && (
        <section className="panel space-y-4 p-6">
          <h2>Internal feedback</h2>
          {!interview.feedbacks?.length ? (
            <p className="text-sm text-slate-500">No feedback recorded yet.</p>
          ) : (
            <ul className="space-y-4">
              {interview.feedbacks.map((item) => (
                <li key={item.id} className="rounded-lg border border-slate-200 p-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong>{item.submittedBy?.email || "Staff"}</strong>
                    <div className="flex items-center gap-2">
                      {item.rating != null && <Badge tone="blue">Rating {item.rating}/10</Badge>}
                      {item.recommendation && (
                        <Badge tone={item.recommendation === "NO" ? "red" : "green"}>
                          {item.recommendation.replaceAll("_", " ")}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-slate-700">{item.feedback}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function LiveInterviews({ params }) {
  const { base } = useAdmin();
  const [status, setStatus] = useState("");
  const [pageNumber, setPageNumber] = useState(1);
  const [pageData, setPageData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const id = params?.id;

  const load = useCallback(
    async (signal) => {
      if (id) return;
      setLoading(true);
      setError("");
      try {
        const result = await fetchAdminInterviewsPage(
          { page: pageNumber, pageSize: 8, filters: { status } },
          signal
        );
        setPageData(result);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setError(err?.message || "Could not load interviews.");
      } finally {
        setLoading(false);
      }
    },
    [id, pageNumber, status]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (id) return <LiveInterviewDetail key={id} id={id} />;

  return (
    <>
      <div className="heading">
        <h1>Interviews</h1>
        <Link className="create" href={base + "/interviews/new"}>
          Schedule interview
        </Link>
      </div>
      {error && <ErrorNotice retry={() => load()}>{error}</ErrorNotice>}
      <section className="panel">
        <div className="max-w-xs p-5">
          <Field
            label="Status"
            options={[
              { value: "", label: "All" },
              { value: "SCHEDULED", label: "Scheduled" },
              { value: "RESCHEDULED", label: "Rescheduled" },
              { value: "COMPLETED", label: "Completed" },
              { value: "CANCELLED", label: "Cancelled" },
            ]}
            value={status}
            onChange={(e) => {
              setPageNumber(1);
              setStatus(e.target.value);
            }}
          />
        </div>
        {loading ? (
          <div className="p-5">
            <LoadingRecords />
          </div>
        ) : (
          pageData && (
            <DataTable
              headers={["Applicant", "Round", "Local time", "Mode", "Status"]}
              page={pageData}
              onPageChange={setPageNumber}
              renderRow={(row) => (
                <>
                  <td>
                    <Link className="text-link" href={base + "/interviews/" + row.id}>
                      {row.application?.student?.fullName || "Applicant"}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {row.application?.opening?.title || ""}
                    </p>
                  </td>
                  <td>
                    Round {row.roundNumber} · {row.title}
                  </td>
                  <td>{new Date(row.scheduledAt).toLocaleString("en-IN")}</td>
                  <td>{row.mode}</td>
                  <td>
                    <Badge
                      tone={
                        row.status === "COMPLETED"
                          ? "green"
                          : row.status === "CANCELLED"
                            ? "gray"
                            : "blue"
                      }
                    >
                      {row.status}
                    </Badge>
                  </td>
                </>
              )}
            />
          )
        )}
      </section>
    </>
  );
}

export default function Interviews({ params }) {
  const { preview } = useAdmin();
  return preview ? <PreviewInterviews params={params} /> : <LiveInterviews params={params} />;
}
