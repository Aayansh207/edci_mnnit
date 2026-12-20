"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Action, Badge, DataTable, Dialog, Field } from "@/components/shared/recruitment-ui";
import { ErrorNotice, LoadingRecords } from "@/components/shared/request-states";
import { normalizeFieldErrors } from "@/lib/api-client";
import { auditFilters, auditQuery, sampleAuditPage } from "./audit-view";
import { fetchAdminAuditPage } from "./admin-api-service";
import { auditColumns } from "./table-columns";
import { useAdminRequest } from "./use-admin-request";
import { useAdmin } from "./workspace";
import { formatIST } from "./dates";

const fields = {
  actorId: ["Actor ID", "Actor UUID"],
  entityId: ["Entity ID", "Entity UUID"],
  action: ["Action", "e.g. ADMIN_UPDATE_STUDENT_PROFILE"],
  entityType: ["Entity type", "e.g. STUDENT_PROFILE"],
  from: ["From", ""],
  to: ["To", ""],
};

// Preserve the exact action code for copying into the filter.
function ActionCode({ action }) {
  return action.split("_").map((word, index) => (
    <span key={index}>
      {index > 0 && (
        <>
          _<wbr />
        </>
      )}
      {word}
    </span>
  ));
}

function AuditDetails({ entry, close }) {
  const [showReason, setShowReason] = useState(false);
  const details = {
    Time: formatIST(entry.createdAt),
    Actor: entry.actor,
    "Actor ID": entry.actorId ?? "—",
    Action: <ActionCode action={entry.action} />,
    Entity: entry.entityType,
    "Entity ID": entry.entityId ?? "—",
  };
  return (
    <Dialog title="Audit event" close={close}>
      <dl className="grid gap-2 text-sm">
        {Object.entries(details).map(([name, value]) => (
          <div key={name} className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2">
            <dt className="text-slate-500">{name}</dt>
            <dd className="break-words font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <section className="mt-5 space-y-3 border-t border-slate-200 pt-4 text-sm">
        <h3 className="font-semibold">Changes</h3>
        {entry.changes.length ? (
          <table className="w-full table-fixed text-left">
            <thead className="text-xs text-slate-500">
              <tr>
                <th scope="col">Field</th>
                <th scope="col">Before</th>
                <th scope="col">After</th>
              </tr>
            </thead>
            <tbody>
              {entry.changes.map(({ label, before, after }) => (
                <tr key={label} className="break-words align-top [&>*]:pr-2 [&>*]:pt-2">
                  <th scope="row" className="font-medium">
                    {label}
                  </th>
                  <td className="text-slate-500">{before}</td>
                  <td>{after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>No changes available for display.</p>
        )}
        <p className="text-xs text-slate-500">Private field values and raw metadata are hidden.</p>
        {entry.reason && (
          <div>
            <button
              className="text-link"
              type="button"
              aria-expanded={showReason}
              onClick={() => setShowReason(!showReason)}
            >
              {showReason ? "Hide correction reason" : "Show correction reason"}
            </button>
            {showReason && (
              <p className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3">
                {entry.reason}
              </p>
            )}
          </div>
        )}
      </section>
    </Dialog>
  );
}

function AuditViewer({ initial }) {
  const { preview, data } = useAdmin();
  const router = useRouter();
  const pathname = usePathname();
  const form = useRef(null);
  const [selectedId, setSelectedId] = useState(null);
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState(() => normalizeFieldErrors(auditFilters(initial).error?.issues));
  const [query, setQuery] = useState(() => {
    const parsed = auditFilters(initial);
    return parsed.success ? auditQuery({ filters: parsed.data }) : null;
  });
  const load = useCallback((signal) => fetchAdminAuditPage(query, signal), [query]);
  const {
    data: results,
    loading,
    error,
    retry,
  } = useAdminRequest(preview || !query ? null : load, { revalidate: true });
  const page = preview && query ? sampleAuditPage(data.auditLogs, query) : results;
  // Keep only the ID in component state. A revoked or replaced page cannot leave
  // its detail dialog visible.
  const selected = page?.items.find((entry) => entry.id === selectedId);

  useEffect(() => {
    if (error) setSelectedId(null);
    if (error?.fields) setErrors(error.fields);
  }, [error]);
  useEffect(() => {
    if (Object.keys(errors).length) form.current?.querySelector('[aria-invalid="true"]')?.focus();
  }, [errors]);

  if (error?.status === 401 || error?.status === 403)
    return (
      <section className="panel space-y-3 p-6" role="alert">
        <h1>Access restricted</h1>
        <p>Your session no longer has access to the audit log.</p>
        <Action secondary onClick={() => window.location.reload()}>
          Check access again
        </Action>
      </section>
    );

  function apply(event) {
    event.preventDefault();
    const parsed = auditFilters(draft);
    if (!parsed.success) {
      setErrors(normalizeFieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    setQuery({ ...auditQuery({ pageSize: query?.pageSize, filters: parsed.data }), sort: query?.sort });
  }

  function clear() {
    if (Object.values(initial).some(Boolean)) {
      router.replace(pathname, { scroll: false });
      return;
    }
    setDraft({});
    setErrors({});
    setQuery(auditQuery({ filters: {} }));
  }

  return (
    <>
      <div className="heading">
        <h1>Audit log</h1>
        {page && (
          <Badge tone="gray">
            {page.total} {page.total === 1 ? "event" : "events"}
          </Badge>
        )}
      </div>
      <section className="panel">
        <form ref={form} onSubmit={apply} className="space-y-4 border-b border-slate-100 p-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Object.entries(fields).map(([name, [label, placeholder]]) => (
              <div key={name} className="min-w-0">
                <Field
                  label={label}
                  type={name === "from" || name === "to" ? "date" : "text"}
                  name={name}
                  placeholder={placeholder}
                  value={draft[name] ?? ""}
                  maxLength={100}
                  autoComplete="off"
                  aria-invalid={Boolean(errors[name])}
                  aria-describedby={errors[name] ? name + "-error" : "audit-hint"}
                  onChange={(event) => {
                    setDraft({ ...draft, [name]: event.target.value });
                    setErrors({});
                  }}
                />
                {errors[name] && (
                  <p role="alert" className="mt-1 text-sm text-rose-700" id={name + "-error"}>
                    {errors[name]}
                  </p>
                )}
              </div>
            ))}
          </div>
          <div className="heading">
            <p className="text-xs leading-5 text-slate-600" id="audit-hint">
              Action and entity type match exactly, ignoring case.
              <br />
              Dates include the full start and end days in IST.
            </p>
            <div className="flex flex-wrap gap-2">
              <Action secondary onClick={clear}>
                Clear
              </Action>
              <Action type="submit">Apply filters</Action>
            </div>
          </div>
        </form>
        {loading && <LoadingRecords />}
        {error && <ErrorNotice retry={retry}>{error.message}</ErrorNotice>}
        {page && (
          <DataTable
            headers={[...auditColumns, "Details"]}
            sort={query.sort}
            onSortChange={(sort) => setQuery({ ...query, page: 1, sort })}
            page={page}
            onPageChange={(page) => setQuery({ ...query, page })}
            empty="No audit events match these filters."
            renderRow={(entry) => (
              <>
                <td>
                  <time dateTime={entry.createdAt}>{formatIST(entry.createdAt)}</time>
                </td>
                <td>
                  <p className="max-w-48 whitespace-normal break-words">{entry.actor}</p>
                </td>
                <td>
                  <span className="block max-w-56 whitespace-normal break-words font-medium text-slate-900">
                    <ActionCode action={entry.action} />
                  </span>
                </td>
                <td>
                  <p>{entry.entityType}</p>
                  <p className="mt-1 max-w-40 break-all whitespace-normal font-mono text-xs text-slate-500">
                    {entry.entityId}
                  </p>
                </td>
                <td>
                  <button
                    type="button"
                    className="text-link min-h-10"
                    onClick={() => setSelectedId(entry.id)}
                  >
                    Inspect
                  </button>
                </td>
              </>
            )}
          />
        )}
      </section>
      {selected && <AuditDetails key={selected.id} entry={selected} close={() => setSelectedId(null)} />}
    </>
  );
}

export default function AuditLogs() {
  const params = useSearchParams();
  const initial = Object.fromEntries(Object.keys(fields).map((key) => [key, params.get(key) ?? ""]));
  return <AuditViewer key={params.toString()} initial={initial} />;
}
