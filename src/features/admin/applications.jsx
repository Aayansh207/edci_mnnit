"use client";
import Link from "next/link";
import { useState } from "react";
import { Action, Badge, DataTable, Field, Dialog } from "@/components/shared/recruitment-ui";
import { useAdmin } from "./workspace";
import { Details, Missing } from "./records";
import { localDate } from "./sample-data";
import { availableActions, reviewBatch } from "./sample-review";

function Review({ records, clear }) {
  const { data, save, permissions, saving } = useAdmin();
  const [action, setAction] = useState("");
  const [results, setResults] = useState([]);
  const choices = [...new Set(records.flatMap(availableActions))].filter(
    (action) => action !== "Select" || permissions.finalSelection,
  );
  async function apply() {
    const ids = records.map((row) => row.id);
    const { updated, results } = reviewBatch(data.applications, ids, action, localDate(new Date()));
    setAction("");
    const count = results.filter((result) => !result.failure).length;
    if (
      count &&
      !(await save({ ...data, applications: updated }, count + " of " + results.length + " updated."))
    )
      return;
    setResults(results);
    clear?.();
  }
  return (
    <>
      {records.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {clear && <strong className="mr-2 text-sm">{records.length} selected</strong>}
          {choices.length ? (
            choices.map((label) => (
              <Action disabled={saving} key={label} secondary onClick={() => setAction(label)}>
                {label}
              </Action>
            ))
          ) : (
            <p className="text-sm">No further actions available.</p>
          )}
        </div>
      )}
      {action && (
        <Dialog close={() => setAction("")} title={action + " — " + records.length + " selected"}>
          <div className="flex justify-end gap-3">
            <Action secondary onClick={() => setAction("")}>
              Cancel
            </Action>
            <Action onClick={apply}>Confirm</Action>
          </div>
        </Dialog>
      )}
      {!!results.length && (
        <Dialog close={() => setResults([])} title="Review results">
          <ul className="space-y-3 text-sm">
            {results.map((item) => (
              <li key={item.id}>
                {item.name} ·{" "}
                <span className={item.failure ? "text-rose-700" : "text-emerald-700"}>
                  {item.failure || "Updated to " + item.status}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-5">
            <Action onClick={() => setResults([])}>Done</Action>
          </div>
        </Dialog>
      )}
    </>
  );
}

function Application({ app }) {
  const { base } = useAdmin();
  return (
    <>
      <Details
        title={app.name}
        back={base + "/applications"}
        fields={{
          Opening: app.opening,
          Company: app.company,
          Email: app.email,
          Status: app.status,
          Academics: [app.branch, app.batch, "CGPA " + app.cgpa].join(" · "),
          Eligibility: app.eligibility + " — " + app.reason,
          Resume: app.resumeUrl?.startsWith("https://") ? (
            <a className="text-link" href={app.resumeUrl} target="_blank" rel="noreferrer">
              View resume
            </a>
          ) : (
            "No resume available"
          ),
        }}
      >
        <Review records={[app]} />
      </Details>
      <section className="panel p-6">
        <h2>Status history</h2>
        <ol className="ml-2 mt-5 space-y-5 border-l border-indigo-200">
          {app.history.map((event, index) => (
            <li key={index} className="flex items-center gap-4 text-sm">
              <span className="-ml-1.5 size-3 rounded-full bg-indigo-500" />
              {event.status}
              <span className="text-slate-500">{event.date}</span>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
const filters = {
  company: "Company",
  opening: "Opening",
  branch: "Branch",
  batch: "Batch",
  status: "Status",
  eligibility: "Eligibility",
};
export default function Applications({ params }) {
  const { base, data } = useAdmin();
  const [values, setValues] = useState({});
  const [selection, setSelection] = useState([]);
  const rows = data.applications.map((app) => {
    const opening = data.openings.find((item) => item.id === app.openingId);
    const company = data.companies.find((item) => item.id === opening.companyId);
    return { ...app, company: company.name, opening: opening.title };
  });
  if (params?.id) {
    const app = rows.find((item) => item.id === params.id);
    return app ? <Application key={app.id} app={app} /> : <Missing section="applications" />;
  }
  const visible = rows.filter((row) =>
    Object.entries(values).every(([key, value]) => !value || row[key] === value),
  );
  function filter(key, value) {
    setSelection([]);
    setValues({ ...values, [key]: value });
  }
  const checkbox = (
    <input
      type="checkbox"
      aria-label="Select all matching applications"
      checked={!!visible.length && selection.length === visible.length}
      onChange={(event) => setSelection(event.target.checked ? visible.map((row) => row.id) : [])}
    />
  );
  return (
    <>
      <div className="heading">
        <h1>Applications</h1>
        <Action
          secondary
          onClick={() => {
            setSelection([]);
            setValues({});
          }}
        >
          Clear filters
        </Action>
      </div>
      <section className="panel">
        <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-4">
          {Object.entries(filters).map(([key, label]) => (
            <Field
              key={key}
              label={label}
              options={[{ value: "", label: "All" }, ...new Set(rows.map((row) => row[key]))]}
              value={values[key] || ""}
              onChange={(event) => filter(key, event.target.value)}
            />
          ))}
          <Field
            type="date"
            label="Submitted on"
            value={values.date || ""}
            onChange={(event) => filter("date", event.target.value)}
          />
        </div>
        <div className={selection.length ? "px-5 pb-5" : ""}>
          <Review
            records={visible.filter((row) => selection.includes(row.id))}
            clear={() => setSelection([])}
          />
        </div>
        <DataTable
          key={JSON.stringify(values)}
          headers={[checkbox, "Applicant", "Opening", "Eligibility", "Status", "Submitted"]}
          rows={visible}
          renderRow={(row) => (
            <>
              <td>
                <input
                  type="checkbox"
                  aria-label={"Select " + row.name}
                  checked={selection.includes(row.id)}
                  onChange={(event) =>
                    setSelection(
                      event.target.checked
                        ? [...selection, row.id]
                        : selection.filter((id) => id !== row.id),
                    )
                  }
                />
              </td>
              <td>
                <Link className="text-link" href={base + "/applications/" + row.id}>
                  {row.name}
                </Link>
                <p className="text-xs text-slate-500">
                  {row.branch} · {row.batch}
                </p>
              </td>
              <td>
                {row.opening}
                <p className="text-xs text-slate-500">{row.company}</p>
              </td>
              <td>{row.eligibility}</td>
              <td>
                <Badge
                  tone={row.status === "Rejected" ? "red" : row.status === "Verified" ? "green" : "blue"}
                >
                  {row.status}
                </Badge>
              </td>
              <td>{row.date}</td>
            </>
          )}
        />
      </section>
    </>
  );
}
