"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdmin } from "./workspace";
import { Action, Badge, DataTable, Field } from "@/components/shared/recruitment-ui";
import { ErrorNotice, LoadingRecords } from "@/components/shared/request-states";
import { Details, ConfirmAction, RecordForm, Missing } from "./records";
import { PaginatedSearchSelect } from "./paginated-select";
import {
  createAdminInterview,
  fetchAdminApplicationsPage,
  fetchAdminOpeningsPage,
  fetchAdminInterview,
  fetchAdminInterviewsPage,
  submitAdminInterviewFeedback,
  updateAdminInterview,
} from "./admin-api-service";
import {
  INTERVIEW_RECOMMENDATIONS,
  isHttpsMeetingLink,
} from "@/modules/interviews/interviews.constants";

import { useAdminRequest } from "./use-admin-request";
import { interviewColumns } from "./table-columns";
import { useTablePage } from "./use-table-page";
import { formatIST, istInput } from "./dates";
import { createInterviewFeedbackSchema } from "@/modules/interviews/interviews.validation";
import { buildInterviewPayload, activeInterview } from "./interview-data";
import { sampleOpeningsPage } from "./opening-data";
import { sampleCandidates, sampleSchedule } from "./sample-interviews";

function useApplications(schedulable) {
  const { preview, data } = useAdmin();
  return useCallback(
    ({ page, pageSize, search }, signal) => {
      const query = { page, pageSize, filters: { search, ...(schedulable && { schedulable: "true" }) } };
      return preview
        ? sampleCandidates(data.applications, query)
        : fetchAdminApplicationsPage(query, signal);
    },
    [preview, data, schedulable],
  );
}

function InterviewDetail({ id }) {
  const { preview, data } = useAdmin();
  const load = useCallback((signal) => fetchAdminInterview(id, signal), [id]);
  const { data: result, loading, error, retry } = useAdminRequest(id === "new" || preview ? null : load);
  if (loading) return <LoadingRecords />;
  if (error) return <ErrorNotice retry={retry}>{error.message}</ErrorNotice>;
  const interview = preview ? data.interviews.find((row) => row.id === id) : result;
  if (id !== "new" && !interview) return <Missing section="interviews" />;
  return <InterviewRecord interview={interview} reload={retry} />;
}

function InterviewRecord({ interview, reload }) {
  const { base, role, preview, save, permissions, setSaving, notify, fail } = useAdmin();
  const router = useRouter();
  const isNew = !interview;
  const [selectedApplicationId, setSelectedApplicationId] = useState("");
  const [selectedApplicationLabel, setSelectedApplicationLabel] = useState("");
  const [editing, setEditing] = useState(isNew);
  const [mode, setMode] = useState(interview?.mode ?? "OFFLINE");
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const canReadFeedback = permissions.feedback;
  const fetchSchedulableCandidates = useApplications(true);

  async function write(fields, notice, feedback = false) {
    if (feedback && !canReadFeedback) return;
    if (preview) {
      const result = await save(
        { type: feedback ? "interviewFeedback" : "schedule", id: interview?.id, fields, role },
        notice,
      );
      if (!result) return;
      if (isNew) router.replace(base + "/interviews/" + result.record.id);
      else {
        setEditing(false);
        setFeedbackOpen(false);
      }
      return;
    }
    setSaving(true);
    try {
      if (isNew) {
        const created = await createAdminInterview(fields);
        router.replace(base + "/interviews/" + created.id);
      } else {
        if (feedback) await submitAdminInterviewFeedback(interview.id, fields);
        else await updateAdminInterview(interview.id, fields);
        reload();
      }
      notify(notice);
    } catch (err) {
      if ([401, 403, 404, 409].includes(err.status)) {
        fail(err.message + " Rechecking the current round.");
        if (!isNew) reload();
        return;
      }
      throw err;
    } finally {
      setSaving(false);
    }
  }

  async function finish(status) {
    try {
      await write({ status }, status === "CANCELLED" ? "Interview cancelled." : "Interview completed.");
    } catch (err) {
      fail(err.message);
      reload();
    }
  }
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

          const payload = buildInterviewPayload(fields, selectedApplicationId);
          await write(payload, isNew ? "Interview scheduled." : "Interview updated.");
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
            pageSize={preview ? 2 : 10}
            getOptionLabel={(app) =>
              `${app.student?.fullName || "Applicant"} · ${app.opening?.title || ""}`
            }
            getOptionMeta={(app) =>
              [
                app.opening?.company?.name,
                app.student?.enrollmentNumber,
                app.status.replaceAll("_", " "),
              ]
                .filter(Boolean)
                .join(" · ")
            }
            placeholder="Search by student name, enrollment or opening"
            emptyText="No shortlisted candidates match your search."
            onChange={(nextId, item) => {
              setSelectedApplicationId(nextId);
              setSelectedApplicationLabel(
                item ? `${item.student?.fullName || "Applicant"} · ${item.opening?.title || ""}` : "",
              );
            }}
          />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Round title"
            name="title"
            minLength={2}
            maxLength={160}
            defaultValue={interview?.title || ""}
            required
          />
          <Field
            label="Round number"
            name="roundNumber"
            max={20}
            type="number"
            min={1}
            defaultValue={interview?.roundNumber ?? ""}
          />
          <Field
            label="Start date and time (IST)"
            type="datetime-local"
            name="scheduledAt"
            defaultValue={istInput(interview?.scheduledAt)}
            required
          />
          <Field
            label="End date and time (IST, optional)"
            type="datetime-local"
            name="endAt"
            defaultValue={istInput(interview?.endAt)}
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
          maxLength={mode === "ONLINE" ? 500 : 255}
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
          maxLength={4000}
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
          await write(createInterviewFeedbackSchema.parse(fields), "Internal feedback recorded.", true);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Rating (0 - 10)" name="rating" type="number" step="any" min={0} max={10} />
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
        <Field
          label="Internal feedback"
          name="feedback"
          minLength={2}
          maxLength={5000}
          multiline
          rows={4}
          required
        />
      </RecordForm>
    );
  }

  const isActive = activeInterview(interview);

  return (
    <div className="space-y-6">
      <Details
        title={interview.application?.student?.fullName || interview.title}
        back={base + "/interviews"}
        fields={{
          Opening: `${interview.application?.opening?.title || "—"} (${interview.application?.opening?.company?.name || "—"})`,
          Round: `Round ${interview.roundNumber} · ${interview.title}`,
          Status: interview.status,
          "Scheduled time": formatIST(interview.scheduledAt),
          ...(interview.endAt ? { "End time": formatIST(interview.endAt) } : {}),
          Mode: interview.mode,
          [interview.mode === "ONLINE" ? "Meeting link" : "Venue"]:
            isActive && interview.mode === "ONLINE" && isHttpsMeetingLink(interview.meetingLink) ? (
              <a href={interview.meetingLink} target="_blank" rel="noreferrer" className="text-link">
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
              confirm={() => finish("CANCELLED")}
            />
            <ConfirmAction
              label="Complete interview"
              subject={`for ${interview.application?.student?.fullName || "applicant"}`}
              confirm={() => finish("COMPLETED")}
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
                  <p className="mt-2 whitespace-pre-wrap break-words text-slate-700">{item.feedback}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

export default function Interviews({ params }) {
  const { base, preview, data } = useAdmin();
  const [filters, setFilters] = useState({});
  const { pageNumber, setPageNumber, sort, changeSort } = useTablePage();
  const id = params?.id;
  const query = useMemo(
    () => ({ page: pageNumber, pageSize: 8, sort, filters: { ...filters, search: filters.search?.trim() } }),
    [pageNumber, filters, sort],
  );
  const load = useCallback((signal) => fetchAdminInterviewsPage(query, signal), [query]);
  const { data: result, error, loading, retry } = useAdminRequest(preview || id ? null : load);
  const applications = useApplications(false);
  const openings = useCallback(
    ({ page, pageSize, search }, signal) => {
      const request = { page, pageSize, filters: { search } };
      return preview ? sampleOpeningsPage(data, request) : fetchAdminOpeningsPage(request, signal);
    },
    [preview, data],
  );
  function change(key, value) {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPageNumber(1);
  }
  if (id) return <InterviewDetail key={id} id={id} />;
  const pageData = preview ? sampleSchedule(data.interviews, query) : result;
  return (
    <>
      <div className="heading">
        <h1>Interviews</h1>
        <Link className="create" href={base + "/interviews/new"}>
          Schedule interview
        </Link>
      </div>
      {error && <ErrorNotice retry={retry}>{error.message}</ErrorNotice>}
      <section className="panel">
        <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-4">
          <Field
            label="Search interviews"
            maxLength={120}
            placeholder="Applicant, round or opening"
            value={filters.search ?? ""}
            onChange={(e) => change("search", e.target.value)}
          />
          <PaginatedSearchSelect
            label="Opening"
            allLabel="All openings"
            fetchPage={openings}
            getOptionLabel={(o) => o.title}
            getOptionMeta={(o) => o.company?.name}
            value={filters.openingId ?? ""}
            onChange={(id) => change("openingId", id)}
          />
          <PaginatedSearchSelect
            label="Application"
            allLabel="All applications"
            fetchPage={applications}
            getOptionLabel={(a) => a.student?.fullName ?? a.id}
            getOptionMeta={(a) => a.opening?.title}
            value={filters.applicationId ?? ""}
            onChange={(id) => change("applicationId", id)}
          />
          <Field
            label="Status"
            options={[
              { value: "", label: "All" },
              { value: "SCHEDULED", label: "Scheduled" },
              { value: "RESCHEDULED", label: "Rescheduled" },
              { value: "COMPLETED", label: "Completed" },
              { value: "CANCELLED", label: "Cancelled" },
            ]}
            value={filters.status ?? ""}
            onChange={(e) => change("status", e.target.value)}
          />
          <Action
            secondary
            onClick={() => {
              setPageNumber(1);
              setFilters({});
            }}
          >
            Clear filters
          </Action>
        </div>
        {loading ? (
          <div className="p-5">
            <LoadingRecords />
          </div>
        ) : (
          pageData && (
            <DataTable
              headers={interviewColumns}
              sort={sort}
              onSortChange={changeSort}
              page={pageData}
              onPageChange={setPageNumber}
              renderRow={(row) => (
                <>
                  <td>
                    <Link className="text-link" href={base + "/interviews/" + row.id}>
                      {row.application?.student?.fullName || "Applicant"}
                    </Link>
                    <p className="text-xs text-slate-500">{row.application?.opening?.title || ""}</p>
                  </td>
                  <td>
                    Round {row.roundNumber} · {row.title}
                  </td>
                  <td>{formatIST(row.scheduledAt)}</td>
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
