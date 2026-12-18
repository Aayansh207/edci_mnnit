"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdmin } from "./workspace";
import { RecordForm, ConfirmAction, Details, Missing, useSaveRecord } from "./records";
import {
  createAdminCompany,
  fetchAdminCompaniesPage,
  fetchAdminCompany,
  updateAdminCompany,
  updateAdminCompanyStatus,
} from "./admin-api-service";
import { Action, Badge, DataTable, Field } from "@/components/shared/recruitment-ui";
import { ErrorNotice, LoadingRecords } from "@/components/shared/request-states";

function PreviewCompany({ company }) {
  const { base } = useAdmin();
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
            (await saveCompany(company ? fields : { active: true, ...fields }, "Company saved.")) &&
            company
          )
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
        confirm={() => saveCompany({ active: !company.active }, "Company status updated.")}
      />
    </Details>
  );
}

function PreviewCompanies({ params }) {
  const { base, data } = useAdmin();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const id = params?.id;
  if (id) {
    const company = data.companies.find((c) => c.id === id);
    if (!company && id !== "new") return <Missing section="companies" />;
    return <PreviewCompany key={id} company={company} />;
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

function LiveCompanyDetail({ id }) {
  const { base, setSaving, notify, fail } = useAdmin();
  const router = useRouter();
  const isNew = id === "new";
  const [company, setCompany] = useState(null);
  const [editing, setEditing] = useState(isNew);
  const [loading, setLoading] = useState(!isNew);
  const [error, setError] = useState("");

  const load = useCallback(
    async (signal) => {
      if (isNew) return;
      setLoading(true);
      setError("");
      try {
        const result = await fetchAdminCompany(id, signal);
        setCompany(result);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setError(err?.message || "Could not load company.");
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
  if (!isNew && !company) return <Missing section="companies" />;

  if (editing) {
    return (
      <RecordForm
        title={company ? "Edit company" : "New company"}
        cancel={company ? () => setEditing(false) : null}
        onSave={async (fields) => {
          setSaving(true);
          try {
            if (company) {
              const updated = await updateAdminCompany(company.id, fields);
              setCompany(updated);
              setEditing(false);
              notify("Company updated.");
            } else {
              const created = await createAdminCompany(fields);
              notify("Company created.");
              router.replace(base + "/companies/" + created.id);
            }
          } catch (err) {
            fail(err?.message || "Unable to save company.");
            return err?.message || "Unable to save company.";
          } finally {
            setSaving(false);
          }
          return "";
        }}
      >
        <Field label="Company name" name="name" defaultValue={company?.name || ""} required />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Industry" name="industry" defaultValue={company?.industry || ""} />
          <Field label="Location" name="location" defaultValue={company?.location || ""} />
          <Field label="Website" name="website" type="url" defaultValue={company?.website || ""} />
          <Field
            label="Contact person"
            name="contactPerson"
            defaultValue={company?.contactPerson || ""}
          />
          <Field
            label="Contact email"
            name="contactEmail"
            type="email"
            defaultValue={company?.contactEmail || ""}
          />
          <Field
            label="Contact phone"
            name="contactPhone"
            defaultValue={company?.contactPhone || ""}
          />
        </div>
        <Field
          label="Description"
          name="description"
          multiline
          rows={3}
          defaultValue={company?.description || ""}
        />
        <Field
          label="Internal admin notes"
          name="adminNotes"
          multiline
          rows={3}
          defaultValue={company?.adminNotes || ""}
        />
      </RecordForm>
    );
  }

  const nextStatus = company.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
  const verb = company.status === "ACTIVE" ? "Deactivate" : "Activate";

  return (
    <div className="space-y-6">
      <Details
        title={company.name}
        back={base + "/companies"}
        fields={{
          Industry: company.industry || "Not specified",
          Location: company.location || "Not specified",
          Website: company.website || "Not specified",
          "Contact person": company.contactPerson || "Not specified",
          "Contact email": company.contactEmail || "Not specified",
          "Contact phone": company.contactPhone || "Not specified",
          Description: company.description || "None",
          "Admin notes (internal)": company.adminNotes || "None",
          Status: company.status,
        }}
      >
        <Action onClick={() => setEditing(true)}>Edit company</Action>
        <ConfirmAction
          label={verb}
          subject={company.name}
          confirm={async () => {
            setSaving(true);
            try {
              const updated = await updateAdminCompanyStatus(company.id, nextStatus);
              setCompany(updated);
              notify(`Company marked ${nextStatus.toLowerCase()}.`);
            } catch (err) {
              fail(err?.message || "Could not update company status.");
            } finally {
              setSaving(false);
            }
          }}
        />
      </Details>
      <section className="panel">
        <h2 className="p-5">Associated openings</h2>
        <DataTable
          headers={["Title", "Type", "Mode", "Deadline", "Status"]}
          rows={company.openings || []}
          empty="No openings created for this company yet."
          renderRow={(o) => (
            <>
              <td>
                <Link className="text-link" href={base + "/openings/" + o.id}>
                  {o.title}
                </Link>
              </td>
              <td>{o.employmentType.replaceAll("_", " ")}</td>
              <td>{o.workMode}</td>
              <td>{new Date(o.deadline).toLocaleDateString("en-IN")}</td>
              <td>
                <Badge tone={o.status === "PUBLISHED" ? "green" : o.status === "DRAFT" ? "amber" : "gray"}>
                  {o.status}
                </Badge>
              </td>
            </>
          )}
        />
      </section>
    </div>
  );
}

function LiveCompanies({ params }) {
  const { base } = useAdmin();
  const [search, setSearch] = useState("");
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
        const result = await fetchAdminCompaniesPage(
          {
            page: pageNumber,
            pageSize: 8,
            filters: { search: search.trim(), status },
          },
          signal
        );
        setPageData(result);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setError(err?.message || "Could not load companies.");
      } finally {
        setLoading(false);
      }
    },
    [id, pageNumber, search, status]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (id) return <LiveCompanyDetail key={id} id={id} />;

  return (
    <>
      <div className="heading">
        <h1>Companies</h1>
        <Link className="create" href={base + "/companies/new"}>
          Add company
        </Link>
      </div>
      {error && <ErrorNotice retry={() => load()}>{error}</ErrorNotice>}
      <section className="panel">
        <div className="heading p-5">
          <Field
            label="Search companies"
            placeholder="Name, location or industry"
            value={search}
            onChange={(e) => {
              setPageNumber(1);
              setSearch(e.target.value);
            }}
          />
          <Field
            label="Status"
            options={[
              { value: "", label: "All" },
              { value: "ACTIVE", label: "Active" },
              { value: "INACTIVE", label: "Inactive" },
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
              headers={["Company", "Industry", "Location", "Contact", "Openings", "Status"]}
              page={pageData}
              onPageChange={setPageNumber}
              renderRow={(c) => (
                <>
                  <td>
                    <Link className="text-link" href={base + "/companies/" + c.id}>
                      {c.name}
                    </Link>
                  </td>
                  <td>{c.industry || "—"}</td>
                  <td>{c.location || "—"}</td>
                  <td>{c.contactEmail || "—"}</td>
                  <td>{c.openingsCount ?? 0}</td>
                  <td>
                    <Badge tone={c.status === "ACTIVE" ? "green" : "gray"}>{c.status}</Badge>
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

export default function Companies({ params }) {
  const { preview } = useAdmin();
  return preview ? <PreviewCompanies params={params} /> : <LiveCompanies params={params} />;
}
