"use client";

import { useState, useRef } from "react";
import { Action, Dialog, Field } from "@/components/shared/recruitment-ui";
import { bulkAdminApplicationAction } from "./admin-api-service";
import { actionsFor, planReview, retryTargets } from "./review-plan";
import { useAdmin } from "./workspace";

export function ReviewBar({ records, clear, onComplete }) {
  const { preview, save, saving, setSaving, fail, notify, permissions } = useAdmin();
  const [pending, setPending] = useState(null);
  const [remarks, setRemarks] = useState("");
  const [outcome, setOutcome] = useState(null);
  const [showResults, setShowResults] = useState(false);
  const busy = useRef(false);
  const choices = new Map();
  for (const row of records)
    for (const item of actionsFor(row)) {
      if (item.action === "Select" && !permissions.finalSelection) continue;
      choices.set(item.action, item);
    }
  const failures = outcome?.results.filter((item) => !item.success) ?? [];
  const targetIds = pending?.rows.filter((row) => !row.skip).map((row) => row.id) ?? [];
  function start(item) {
    setRemarks("");
    setPending({ item, rows: planReview(records, item.action) });
  }
  function retry() {
    const ids = retryTargets(outcome.results);
    setShowResults(false);
    setRemarks(outcome.remarks);
    setPending({ item: outcome.item, rows: outcome.rows.filter((row) => ids.includes(row.id)) });
  }
  async function apply() {
    if (!targetIds.length || busy.current || saving) return;
    busy.current = true;
    const { item, rows } = pending;
    const note = remarks.trim();
    setPending(null);
    try {
      let results;
      if (preview) {
        const response = await save({
          type: "review",
          ids: targetIds,
          action: item.action,
          remarks: note,
        });
        if (!response) {
          setPending({ ...pending, error: "No changes were saved. Try again." });
          return;
        }
        results = response.results.map((row) => ({
          applicationId: row.id,
          studentName: row.name,
          success: !row.failure,
          status: row.status,
          error: row.failure,
        }));
      } else {
        setSaving(true);
        const response = await bulkAdminApplicationAction({
          applicationIds: targetIds,
          action: item.action,
          remarks: note || undefined,
        });
        results = response.results;
        notify(results.filter((r) => r.success).length + " of " + targetIds.length + " updated.");
      }
      const skipped = rows
        .filter((row) => row.skip)
        .map((row) => ({
          applicationId: row.id,
          studentName: row.name,
          success: false,
          skipped: true,
          error: row.warning,
        }));
      setOutcome({ item, rows, remarks: note, results: [...results, ...skipped] });
      setShowResults(true);
      clear?.();
      onComplete?.();
    } catch (error) {
      if ([401, 403].includes(error.status)) {
        setOutcome(null);
        clear?.();
        onComplete?.();
      } else if (error.status >= 400 && error.status < 500)
        setPending({ ...pending, error: error.fields?.remarks ?? error.message });
      else {
        clear?.();
        onComplete?.();
      }
      fail?.(error.message + " Check application history before repeating an uncertain update.");
    } finally {
      busy.current = false;
      if (!preview) setSaving(false);
    }
  }
  return (
    <div className={clear ? "px-5 pb-4" : "space-y-3"}>
      {clear && (
        <p className="mb-3 text-xs text-slate-600">
          Selection applies to this page only. Changing pages, filters or sort order clears it.
        </p>
      )}
      {!!records.length && (
        <div className="flex flex-wrap items-center gap-2">
          {clear && <strong className="text-sm">{records.length} selected</strong>}
          {choices.size ? (
            Array.from(choices.values()).map((item) => (
              <Action key={item.action} disabled={saving} secondary onClick={() => start(item)}>
                {item.label}
              </Action>
            ))
          ) : (
            <p className="text-sm">No further actions available.</p>
          )}
        </div>
      )}
      {!!failures.length && !showResults && (
        <div role="status" className="my-2 space-y-1 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
          {failures.map((r) => (
            <p key={r.applicationId}>
              {r.studentName || r.applicationId} · {r.error}
            </p>
          ))}
          <button type="button" className="text-link" onClick={() => setShowResults(true)}>
            Review results
          </button>
        </div>
      )}
      {pending && (
        <Dialog
          close={() => setPending(null)}
          title={pending.item.label + " — " + pending.rows.length + " selected"}
        >
          <p className="mb-3 text-sm">
            {targetIds.length} of {pending.rows.length} will be submitted. Each application is checked
            separately.
          </p>
          <ul className="mb-4 max-h-48 space-y-2 overflow-auto text-sm">
            {pending.rows.map((row) => (
              <li key={row.id}>
                {row.name} · {row.status.replaceAll("_", " ")}
                {row.warning && <p className="text-amber-800">{row.warning}</p>}
              </li>
            ))}
          </ul>
          <Field
            label="Internal remarks (staff-only, optional)"
            multiline
            rows={2}
            maxLength={2000}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
          />
          {pending.error && (
            <p role="alert" className="text-sm text-rose-700">
              {pending.error}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-3">
            <Action secondary onClick={() => setPending(null)}>
              Cancel
            </Action>
            <Action disabled={!targetIds.length || saving} onClick={apply}>
              Confirm
            </Action>
          </div>
        </Dialog>
      )}
      {showResults && outcome && (
        <Dialog close={() => setShowResults(false)} title="Review results">
          <ul className="space-y-3 text-sm">
            {outcome.results.map((row) => (
              <li key={row.applicationId}>
                {row.studentName || row.applicationId} ·{" "}
                <span className={row.success ? "text-emerald-800" : "text-rose-700"}>
                  {row.success ? "Updated to " + row.status : row.error}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            {retryTargets(outcome.results).length > 0 && (
              <Action secondary disabled={saving} onClick={retry}>
                Retry failed only
              </Action>
            )}
            <Action onClick={() => setShowResults(false)}>Done</Action>
          </div>
        </Dialog>
      )}
    </div>
  );
}
