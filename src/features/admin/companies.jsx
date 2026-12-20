"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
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

import { useAdminRequest } from "./use-admin-request";
import { associatedOpeningColumns, companyColumns } from "./table-columns";
import { useTablePage } from "./use-table-page";
import { createCompanySchema, updateCompanySchema } from "@/modules/companies/companies.validation";
import { companyPage, companyChanges } from "./company-data";

function CompanyDetail({ id }) {
  const { base, preview, data, setSaving, notify, fail } = useAdmin();
  const router = useRouter();
  const isNew = id === "new";
  const [editing, setEditing] = useState(isNew);
  const fetchCompany = useCallback((signal) => fetchAdminCompany(id, signal), [id]);
  const {
    data: result,
    loading,
    error,
    retry,
  } = useAdminRequest(preview || isNew ? null : fetchCompany);
  const company = preview ? data.companies.find((item) => item.id === id) : result;
  const saveSample = useSaveRecord("companies", company);

  if (loading) return <LoadingRecords />;
  if (error) return <ErrorNotice retry={retry}>{error.message}</ErrorNotice>;
  if (!isNew && !company) return <Missing section="companies" />;

  async function submit(values) {
    const fields = company
      ? updateCompanySchema.parse(companyChanges(company, values))
      : createCompanySchema.parse(values);
    if (!Object.keys(fields).length) return "Change at least one company field before saving.";
    if (preview) {
      const saved = await saveSample({ ...fields, active: company?.active ?? true }, "Company saved.");
      if (saved && company) setEditing(false);
      return;
    }
    setSaving(true);
    try {
      if (company) {
        await updateAdminCompany(id, fields);
        notify("Company updated.");
        setEditing(false);
        retry();
      } else {
        const created = await createAdminCompany(fields);
        notify("Company created.");
        router.replace(base + "/companies/" + created.id);
      }
    } finally {
      setSaving(false);
    }
  }

  if (editing)
    return (
      <RecordForm
        title={company ? "Edit company" : "New company"}
        cancel={company ? () => setEditing(false) : null}
        onSave={submit}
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
          <Field label="Contact phone" name="contactPhone" defaultValue={company?.contactPhone || ""} />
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

  const active = company.status === "ACTIVE";
  const verb = active ? "Deactivate" : "Activate";
  const published = company.openings?.filter((o) => o.status === "PUBLISHED").length ?? 0;
  async function toggleStatus() {
    if (preview) return saveSample({ active: !active }, "Company status updated.");
    setSaving(true);
    try {
      await updateAdminCompanyStatus(id, active ? "INACTIVE" : "ACTIVE");
      notify("Company status updated.");
      retry();
    } catch (err) {
      fail(err.message);
      if ([401, 403, 409].includes(err.status)) retry();
    } finally {
      setSaving(false);
    }
  }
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
          description={
            active
              ? `This company has ${published} published opening(s). Deactivation blocks new applications and publication. Existing openings and application history will be kept.`
              : "Eligible published openings can accept applications again until their deadlines."
          }
          confirm={toggleStatus}
        />
      </Details>
      <section className="panel">
        <h2 className="p-5">Associated openings</h2>
        <DataTable
          headers={associatedOpeningColumns}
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
              <td>{new Date(o.deadline).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
              <td>
                <Badge
                  tone={o.status === "PUBLISHED" ? "green" : o.status === "DRAFT" ? "amber" : "gray"}
                >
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

export default function Companies({ params }) {
  const { base, data, preview } = useAdmin();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const { pageNumber, setPageNumber, sort, changeSort } = useTablePage();
  const id = params?.id;
  const query = useMemo(
    () => ({ page: pageNumber, pageSize: 8, sort, filters: { search: search.trim(), status } }),
    [pageNumber, search, status, sort],
  );
  const load = useCallback((signal) => fetchAdminCompaniesPage(query, signal), [query]);
  const { data: result, error, loading, retry } = useAdminRequest(preview || id ? null : load);
  if (id) return <CompanyDetail key={id} id={id} />;
  const pageData = preview ? companyPage(data.companies, query) : result;
  return (
    <>
      <div className="heading">
        <h1>Companies</h1>
        <Link className="create" href={base + "/companies/new"}>
          Add company
        </Link>
      </div>
      {error && <ErrorNotice retry={retry}>{error}</ErrorNotice>}
      <section className="panel">
        <div className="heading p-5">
          <Field
            label="Search companies"
            placeholder="Name, location or industry"
            maxLength={120}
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
          <Action
            secondary
            onClick={() => {
              setSearch("");
              setStatus("");
              setPageNumber(1);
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
              headers={companyColumns}
              sort={sort}
              onSortChange={changeSort}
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
