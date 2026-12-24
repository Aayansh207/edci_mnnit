"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FileUp, Plus, RefreshCw } from "lucide-react";
import { requestJson } from "@/lib/api-client";
import { ErrorNotice, LoadingRecords, Notification } from "@/components/shared/request-states";
import ProfileRequired from "@/components/student/profile-required";
import ExtractionReviewPanel from "@/components/student/extraction-review-panel";
import AcademicRecordCard from "@/components/student/academic-record-card";
import AcademicFormDialog from "@/components/student/academic-form-dialog";
import { QUALIFICATION_LABELS } from "./academics-utils";
import { extractAcademicDraftFromFile } from "./resume-extraction";
import styles from "./student-records.module.css";

export default function StudentAcademicsResumeView() {
  const [academics, setAcademics] = useState([]);
  const [missingProfile, setMissingProfile] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [dialogRecord, setDialogRecord] = useState(undefined);
  const [targetId, setTargetId] = useState("");
  const [draft, setDraft] = useState(null);
  const [reading, setReading] = useState(false);
  const [fileError, setFileError] = useState("");
  const [notice, setNotice] = useState("");
  const fileInput = useRef(null);
  const review = useRef(null);
  const chooseFile = useRef(null);
  const record = academics.find((item) => item.id === targetId);

  const load = useCallback(async (signal) => {
    setLoading(true);
    setLoadError("");
    try {
      const { data } = await requestJson("v1/student/academics", { signal });
      if (signal?.aborted) return;
      const records = data?.academics ?? [];
      setAcademics(records);
      setMissingProfile(Boolean(data?.profileRequired));
      setTargetId(records.length === 1 ? records[0].id : "");
    } catch (err) {
      if (!signal?.aborted) setLoadError(err.message || "Could not load your academic records.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    if (draft) review.current?.focus();
  }, [draft]);

  async function importResume(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || reading) return;
    setFileError("");
    setReading(true);
    setNotice("");
    try {
      const result = await extractAcademicDraftFromFile(file);
      setDraft(result);
    } catch (err) {
      setFileError(err.message || "Unable to read this résumé. Try another PDF.");
    } finally {
      setReading(false);
    }
  }

  function saved(updated, created) {
    setAcademics((items) => created
      ? [updated, ...items]
      : items.map((item) => item.id === updated.id ? updated : item));
    setTargetId(updated.id);
    setDialogRecord(undefined);
    setDraft(null);
    setFileError("");
    setNotice(created ? "Academic record added." : "Academic record updated.");
  }

  if (loading) return <LoadingRecords />;
  if (missingProfile) return <ProfileRequired title="Academics & Résumé"
    description="Create a student profile before adding your academic details." />;
  if (loadError) return <ErrorNotice retry={() => load()}>{loadError}</ErrorNotice>;

  return (
    <div className="space-y-6">
      <div>
        <h1>Academics &amp; Résumé</h1>
        <p className="mt-2 text-sm text-slate-600">Import your education from a résumé, then check the details before saving.</p>
      </div>

      <section className={styles.importPanel} aria-label="Import academic details">
        <FileUp aria-hidden="true" size={25} />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">Import from PDF</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            Up to 1 MB. The PDF stays on this device. Only the academic fields you confirm are saved.
          </p>
          {academics.length > 0 && (
            <label className="mt-3 flex flex-wrap items-center gap-2 text-sm font-medium">
              Record
              <select className="min-h-10 max-w-full rounded-lg border border-slate-200 bg-white px-2 text-sm"
                value={targetId} disabled={reading || Boolean(draft)} onChange={(e) => setTargetId(e.target.value)}>
                <option value="">New qualification</option>
                {academics.map((item) => (
                  <option key={item.id} value={item.id}>
                    {QUALIFICATION_LABELS[item.qualification] || item.qualification} · {item.passingYear} · {item.institution}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <input type="file" accept=".pdf,application/pdf" hidden ref={fileInput} onChange={importResume} />
        <button type="button" ref={chooseFile} className={styles.primary} onClick={() => fileInput.current?.click()}
          disabled={reading || Boolean(draft)}>
          {reading ? <><RefreshCw className="animate-spin" size={16} aria-hidden="true" /> Reading PDF…</>
            : academics.length ? "Update résumé" : "Add résumé"}
        </button>
      </section>
      {fileError && <ErrorNotice dismiss={() => setFileError("")}>{fileError}</ErrorNotice>}

      {draft ? (
        <div ref={review} tabIndex={-1} className="scroll-mt-24 outline-none">
          <ExtractionReviewPanel draft={draft} record={record}
            onCancel={() => {
              setDraft(null);
              requestAnimationFrame(() => chooseFile.current?.focus());
            }}
            onSaved={saved} />
        </div>
      ) : (
        <section className="space-y-4" aria-label="Academic details">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Academic details</h2>
            <button type="button" disabled={reading} onClick={() => setDialogRecord(null)}
              className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:underline">
              <Plus size={16} aria-hidden="true" /> Add manually
            </button>
          </div>
          {!academics.length && <p className="text-sm text-slate-600">No qualifications added yet.</p>}
          {academics.map((item) => (
            <AcademicRecordCard key={item.id} record={item}
              onEdit={() => { if (!reading) setDialogRecord(item); }} />
          ))}
        </section>
      )}

      {dialogRecord !== undefined && (
        <AcademicFormDialog record={dialogRecord} onClose={() => setDialogRecord(undefined)} onSaved={saved} />
      )}
      {notice && <Notification dismiss={() => setNotice("")}>{notice}</Notification>}
    </div>
  );
}
