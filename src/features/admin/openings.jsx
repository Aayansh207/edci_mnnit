"use client";
import { useState } from "react";
import Link from "next/link";
import { Action, Badge, DataTable, Field } from "@/components/shared/recruitment-ui";
import { useAdmin } from "./workspace";
import { localDate } from "./sample-data";
import { RecordForm, ConfirmAction, Details, Missing, useSaveRecord } from "./records";

// Illustrative only. The API must supply allowed actions when connected.
const sampleActions = {
  Draft: { Publish: "Published", Archive: "Archived" },
  Published: { Pause: "Paused", Close: "Closed" },
  Paused: { Resume: "Published", Close: "Closed" },
  Closed: { Archive: "Archived" },
  Archived: {},
};
function Opening({ opening }) {
  const { base, data, permissions } = useAdmin();
  const [editing, setEditing] = useState(!opening);
  const [error, setError] = useState("");
  const save = useSaveRecord("openings", opening);
  const company = data.companies.find((c) => c.id === opening?.companyId);
  const choices = data.companies
    .filter((c) => c.active || c.id === opening?.companyId)
    .map((c) => ({ label: c.name, value: c.id }));
  if (editing)
    return (
      <RecordForm
        title={opening ? "Edit opening" : "New opening"}
        cancel={opening ? () => setEditing(false) : null}
        onSave={async (fields) => {
          if (!data.companies.find((c) => c.id === fields.companyId)?.active)
            return "Choose an active company.";
          if (
            (await save({ status: opening?.status || "Draft", ...fields }, "Opening saved.")) &&
            opening
          )
            setEditing(false);
        }}
      >
        <Field label="Title" name="title" defaultValue={opening?.title} required />
        <Field
          label="Company"
          name="companyId"
          options={[{ value: "", label: "Choose a company" }, ...choices]}
          defaultValue={opening?.companyId}
          required
        />
        <Field
          label="Description"
          name="description"
          multiline
          rows={4}
          defaultValue={opening?.description}
          required
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Employment type"
            name="type"
            options={["Internship", "Full-time", "Part-time"]}
            defaultValue={opening?.type}
          />
          <Field
            label="Work mode"
            name="mode"
            options={["On-site", "Hybrid", "Remote"]}
            defaultValue={opening?.mode}
          />
          <Field label="Location" name="location" required defaultValue={opening?.location} />
          <Field
            label="Deadline"
            name="deadline"
            type="date"
            required
            min={localDate(new Date())}
            defaultValue={opening?.deadline}
          />
        </div>
        <Field
          label="Eligibility criteria"
          name="eligibility"
          required
          multiline
          defaultValue={opening?.eligibility}
        />
      </RecordForm>
    );
  return (
    <Details
      title={opening.title}
      back={base + "/openings"}
      fields={{
        Company: company.name,
        Status: opening.status,
        Description: opening.description,
        Type: opening.type,
        Mode: opening.mode,
        Location: opening.location,
        Deadline: opening.deadline,
        Eligibility: opening.eligibility,
      }}
    >
      {permissions.manageOpenings && !["Closed", "Archived"].includes(opening.status) && (
        <Action onClick={() => setEditing(true)}>Edit opening</Action>
      )}
      {Object.entries(sampleActions[opening.status])
        .filter(([label]) => permissions.manageOpenings && (label !== "Archive" || permissions.archive))
        .map(([label, status]) => (
          <ConfirmAction
            key={label}
            label={label}
            subject={opening.title}
            confirm={() => {
              if (
                status === "Published" &&
                (!company.active || opening.deadline < localDate(new Date()))
              ) {
                setError("Check that the company is active and the deadline has not passed.");
                return;
              }
              setError("");
              save({ status }, "Opening status updated.");
            }}
          />
        ))}
      {error && (
        <p role="alert" className="text-rose-700">
          {error}
        </p>
      )}
    </Details>
  );
}

export default function Openings({ params }) {
  const { base, data, permissions } = useAdmin();
  const [status, setStatus] = useState("All");
  const id = params?.id;
  if (id) {
    const opening = data.openings.find((o) => o.id === id);
    if (!opening && id !== "new") return <Missing section="openings" />;
    return <Opening key={id} opening={opening} />;
  }
  const rows = data.openings.filter((o) => status === "All" || status === o.status);
  return (
    <>
      <div className="heading">
        <h1>Openings</h1>
        {permissions.create.includes("openings") && (
          <Link className="create" href={base + "/openings/new"}>
            New opening
          </Link>
        )}
      </div>
      <section className="panel">
        <div className="max-w-xs p-5">
          <Field
            label="Status"
            options={["All", ...Object.keys(sampleActions)]}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          />
        </div>
        <DataTable
          key={status}
          headers={["Title", "Company", "Type", "Deadline", "Status"]}
          rows={rows}
          renderRow={(o) => (
            <>
              <td>
                <Link className="text-link" href={base + "/openings/" + o.id}>
                  {o.title}
                </Link>
              </td>
              <td>{data.companies.find((c) => c.id === o.companyId)?.name}</td>
              <td>{o.type}</td>
              <td>{o.deadline}</td>
              <td>
                <Badge
                  tone={o.status === "Published" ? "green" : o.status === "Draft" ? "amber" : "gray"}
                >
                  {o.status}
                </Badge>
              </td>
            </>
          )}
        />
      </section>
    </>
  );
}
