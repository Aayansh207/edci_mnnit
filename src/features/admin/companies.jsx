"use client";
import Link from "next/link";
import { useState } from "react";
import { useAdmin } from "./workspace";
import { RecordForm, ConfirmAction, Details, Missing, useSaveRecord } from "./records";
import { Action, Badge, DataTable, Field } from "@/components/shared/recruitment-ui";

function Company({ company }) {
  const { base, data, save } = useAdmin();
  const [editing, setEditing] = useState(!company);
  const saveCompany = useSaveRecord("companies", company);
  const verb = company?.active ? "Deactivate" : "Activate";
  if (editing)
    return (
      <RecordForm
        title={company ? "Edit company" : "New company"}
        cancel={company ? () => setEditing(false) : null}
        onSave={async (fields) => {
          if (
            data.companies.some(
              (c) => c.id !== company?.id && c.name.toLowerCase() === fields.name.toLowerCase(),
            )
          )
            return "A company with this name already exists.";
          if ((await saveCompany({ active: true, ...company, ...fields }, "Company saved.")) && company)
            setEditing(false);
        }}
      >
        <Field label="Company name" name="name" defaultValue={company?.name} required />
        <Field label="Sector" name="sector" defaultValue={company?.sector} required />
        <Field label="City" name="city" defaultValue={company?.city} required />
        <Field label="Contact email" name="email" type="email" defaultValue={company?.email} required />
      </RecordForm>
    );
  return (
    <Details
      title={company.name}
      back={base + "/companies"}
      fields={{
        Sector: company.sector,
        City: company.city,
        Contact: company.email,
        Status: company.active ? "Active" : "Inactive",
      }}
    >
      <Action onClick={() => setEditing(true)}>Edit company</Action>
      <ConfirmAction
        label={verb}
        subject={company.name}
        confirm={() =>
          save(
            {
              ...data,
              companies: data.companies.map((c) =>
                c.id === company.id ? { ...c, active: !c.active } : c,
              ),
            },
            "Company status updated.",
          )
        }
      />
    </Details>
  );
}

export default function Companies({ params }) {
  const { base, data } = useAdmin();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const id = params?.id;
  if (id) {
    const company = data.companies.find((c) => c.id === id);
    if (!company && id !== "new") return <Missing section="companies" />;
    return <Company key={id} company={company} />;
  }
  const rows = data.companies.filter(
    (c) =>
      [c.name, c.city, c.sector].join(" ").toLowerCase().includes(query.trim().toLowerCase()) &&
      (status === "All" || c.active === (status === "Active")),
  );
  return (
    <>
      <div className="heading">
        <h1>Companies</h1>
        <Link className="create" href={base + "/companies/new"}>
          Add company
        </Link>
      </div>
      <section className="panel">
        <div className="heading p-5">
          <Field
            label="Search companies"
            placeholder="Name, city or sector"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Field
            label="Status"
            options={["All", "Active", "Inactive"]}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          />
        </div>
        <DataTable
          key={query + status}
          headers={["Company", "Sector", "City", "Contact", "Status"]}
          rows={rows}
          renderRow={(c) => (
            <>
              <td>
                <Link className="text-link" href={base + "/companies/" + c.id}>
                  {c.name}
                </Link>
              </td>
              <td>{c.sector}</td>
              <td>{c.city}</td>
              <td>{c.email}</td>
              <td>
                <Badge tone={c.active ? "green" : "gray"}>{c.active ? "Active" : "Inactive"}</Badge>
              </td>
            </>
          )}
        />
      </section>
    </>
  );
}
