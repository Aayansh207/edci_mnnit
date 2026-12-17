"use client";
import Link from "next/link";
import { useState } from "react";
import { useAdmin } from "./workspace";
import { Action, Badge, DataTable, Field } from "@/components/shared/recruitment-ui";
import { Details, ConfirmAction, RecordForm, Missing, useSaveRecord } from "./records";

function Interview({ interview }) {
  const { data, base, permissions } = useAdmin();
  const [editing, setEditing] = useState(!interview);
  const [mode, setMode] = useState(interview?.mode || "In person");
  const [feedback, setFeedback] = useState(false);
  const save = useSaveRecord("interviews", interview);
  const canReadFeedback = permissions.feedback;
  const candidates = data.applications.filter(
    (app) => app.status === "Interview" || app.id === interview?.applicationId,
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

export default function Interviews({ params }) {
  const { data, base } = useAdmin();
  const id = params?.id;
  if (id) {
    const interview = data.interviews.find((item) => item.id === id);
    if (!interview && id !== "new") return <Missing section="interviews" />;
    return <Interview key={id} interview={interview} />;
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
