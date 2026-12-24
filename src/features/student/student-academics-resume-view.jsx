"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, FileText, GraduationCap, Plus, RefreshCw } from "lucide-react";
import { ApiError, requestJson } from "@/lib/api-client";
import {
  EmptyState,
  ErrorNotice,
  LoadingRecords,
  Notification,
} from "@/components/shared/request-states";
import ProfileRequired from "@/components/student/profile-required";
import ProfileCompletionCard from "@/components/student/profile-completion-card";
import ResumeUploadPanel from "@/components/student/resume-upload-panel";
import ExtractionReviewPanel from "@/components/student/extraction-review-panel";
import AcademicRecordCard from "@/components/student/academic-record-card";
import AcademicFormDialog from "@/components/student/academic-form-dialog";
import { formatFileSize, formatUploadDate } from "@/features/student/resumes-utils";
import { extractAcademicDraftFromFile } from "@/features/student/resume-extraction";

export default function StudentAcademicsResumeView() {
  const [academics, setAcademics] = useState([]);
  const [resumes, setResumes] = useState([]);
  const [completion, setCompletion] = useState(null);
  const [missingProfile, setMissingProfile] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [dialogRecord, setDialogRecord] = useState(undefined);
  const [extractionDraft, setExtractionDraft] = useState(null);
  const [extracting, setExtracting] = useState(false);
  const [notice, setNotice] = useState("");

  const requestIdRef = useRef(0);

  const loadCompletion = useCallback(async () => {
    try {
      const res = await requestJson("v1/student/profile");
      setCompletion(res?.data?.completion ?? null);
    } catch {
      // Keep existing completion display if refresh fails.
    }
  }, []);

  const loadAll = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setLoadError("");
    setMissingProfile(false);

    try {
      const [academicsRes, resumesRes, profileRes] = await Promise.allSettled([
        requestJson("v1/student/academics"),
        requestJson("v1/student/resumes"),
        requestJson("v1/student/profile"),
      ]);

      if (reqId !== requestIdRef.current) return;

      if (profileRes.status === "fulfilled") {
        setCompletion(profileRes.value?.data?.completion ?? null);
      }

      if (academicsRes.status === "fulfilled") {
        const list = Array.isArray(academicsRes.value?.data?.academics)
          ? academicsRes.value.data.academics
          : [];
        if (academicsRes.value.data?.profileRequired === true) {
          setMissingProfile(true);
        }
        setAcademics(list);
      } else {
        const error = academicsRes.reason;
        setLoadError(
          error instanceof ApiError
            ? error.message
            : "Could not load academic records. Please retry."
        );
      }

      if (resumesRes.status === "fulfilled") {
        const list = Array.isArray(resumesRes.value?.data?.resumes)
          ? resumesRes.value.data.resumes
          : [];
        if (resumesRes.value.data?.profileRequired === true) {
          setMissingProfile(true);
        }
        setResumes(list);
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadAll();
    return () => {
      requestIdRef.current += 1;
    };
  }, [loadAll]);

  function handleAcademicSaved(savedRecord, isCreate) {
    if (savedRecord) {
      setAcademics((prev) => {
        if (isCreate) return [savedRecord, ...prev];
        return prev.map((item) =>
          item.id === savedRecord.id ? savedRecord : item
        );
      });
    }
    setDialogRecord(undefined);
    setNotice(isCreate ? "Academic record added." : "Academic record updated.");
    loadCompletion();
  }

  function handleResumeUploaded(uploadedResume) {
    if (uploadedResume) {
      setResumes((prev) => {
        const filtered = prev.filter((item) => item.id !== uploadedResume.id);
        return [uploadedResume, ...filtered];
      });
    }
    setNotice(
      resumes.length > 0
        ? "Résumé updated and ready for applications."
        : "Résumé added and ready for applications."
    );
    loadCompletion();
  }

  async function handleExtractDraft(file) {
    if (!file || extracting) return;
    setExtracting(true);
    try {
      const draft = await extractAcademicDraftFromFile(file);
      setExtractionDraft({
        fileName: file.name || "selected.pdf",
        draft,
      });
    } finally {
      setExtracting(false);
    }
  }

  function handleDraftSaved(savedRecord) {
    if (savedRecord) {
      setAcademics((prev) => [savedRecord, ...prev]);
    }
    setExtractionDraft(null);
    setNotice("Confirmed academic record saved. Temporary draft discarded.");
    loadCompletion();
  }

  if (loading) {
    return <LoadingRecords />;
  }

  if (missingProfile) {
    return (
      <ProfileRequired
        title="Academics & Résumé"
        description="Complete your student profile first before uploading a résumé or adding academic records."
      />
    );
  }

  if (loadError) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Academics &amp; Résumé
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Upload your latest PDF résumé (max 1 MB) and keep your academic records up to date.
          </p>
        </div>
        <ErrorNotice retry={loadAll}>{loadError}</ErrorNotice>
      </div>
    );
  }

  const readyResumes = resumes.filter((item) => item.status === "READY");
  const currentResume =
    readyResumes.find((item) => item.isDefault) ?? readyResumes[0] ?? null;
  const hasExistingResumes = readyResumes.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Academics &amp; Résumé
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Upload your PDF résumé (max 1 MB) first, then review or update your academic details below.
          </p>
        </div>

        <button
          type="button"
          onClick={loadAll}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          <RefreshCw size={15} aria-hidden="true" />
          Refresh
        </button>
      </div>

      <ProfileCompletionCard completion={completion} />

      {/* Step 1: Résumé file picker */}
      <div className="space-y-3">
        {currentResume && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-5 py-3.5 text-sm text-emerald-950">
            <div className="flex min-w-0 items-center gap-3">
              <FileText
                size={18}
                className="shrink-0 text-emerald-700"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="truncate font-semibold">{currentResume.title}</p>
                <p className="text-xs text-emerald-800">
                  {currentResume.originalName} · {formatFileSize(currentResume.sizeBytes)} · Uploaded{" "}
                  {formatUploadDate(currentResume.createdAt)}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800">
              <CheckCircle2 size={13} aria-hidden="true" />
              Current résumé
            </span>
          </div>
        )}

        <ResumeUploadPanel
          hasExistingResumes={hasExistingResumes}
          onUploaded={handleResumeUploaded}
          onExtractDraft={handleExtractDraft}
          extracting={extracting}
        />

        {extractionDraft && (
          <ExtractionReviewPanel
            draft={extractionDraft.draft}
            fileName={extractionDraft.fileName}
            onCancel={() => setExtractionDraft(null)}
            onSaved={handleDraftSaved}
          />
        )}
      </div>

      {/* Step 2: Editable academic summary & records */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-indigo-50 text-indigo-600">
              <GraduationCap size={18} aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Academic details
              </h2>
              <p className="text-xs text-slate-500">
                Keep your saved qualifications accurate for opening eligibility checks.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDialogRecord(null)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            <Plus size={16} aria-hidden="true" />
            Add academic record
          </button>
        </div>

        {academics.length === 0 ? (
          <EmptyState
            title="No academic records yet"
            description="Add at least one qualification (such as Class 10, Class 12, or UG) to complete your profile and apply for openings."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {academics.map((record) => (
              <AcademicRecordCard
                key={record.id}
                record={record}
                onEdit={() => setDialogRecord(record)}
              />
            ))}
          </div>
        )}
      </section>

      {dialogRecord !== undefined && (
        <AcademicFormDialog
          record={dialogRecord}
          onClose={() => setDialogRecord(undefined)}
          onSaved={handleAcademicSaved}
        />
      )}

      {notice && (
        <Notification dismiss={() => setNotice("")}>{notice}</Notification>
      )}
    </div>
  );
}
