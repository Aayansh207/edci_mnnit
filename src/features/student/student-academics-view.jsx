"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus, RefreshCw, UserCheck } from "lucide-react";
import { ApiError, requestJson } from "@/lib/api-client";
import {
  EmptyState,
  ErrorNotice,
  LoadingRecords,
  Notification,
} from "@/components/shared/request-states";
import ProfileCompletionCard from "@/components/student/profile-completion-card";
import AcademicRecordCard from "@/components/student/academic-record-card";
import AcademicFormDialog from "@/components/student/academic-form-dialog";

export default function StudentAcademicsView() {
  const [academics, setAcademics] = useState([]);
  const [completion, setCompletion] = useState(null);
  const [missingProfile, setMissingProfile] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [dialogRecord, setDialogRecord] = useState(undefined);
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
      const [academicsRes, profileRes] = await Promise.allSettled([
        requestJson("v1/student/academics"),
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
        setAcademics(list);
      } else {
        const error = academicsRes.reason;
        if (error instanceof ApiError && error.status === 404) {
          setMissingProfile(true);
          setAcademics([]);
        } else {
          setLoadError(
            error instanceof ApiError
              ? error.message
              : "Could not load academic records. Please retry."
          );
        }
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

  function handleSaved(savedRecord, isCreate) {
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

  if (loading) {
    return <LoadingRecords />;
  }

  if (missingProfile) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Academic details
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Keep your branch, CGPA, passing year, and backlog information up to
            date.
          </p>
        </div>

        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <div className="flex items-start gap-3">
            <UserCheck
              size={22}
              className="mt-0.5 shrink-0 text-amber-700"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-base font-semibold text-amber-950">
                Create your student profile first
              </h2>
              <p className="mt-1 text-sm text-amber-900">
                You need a saved student profile before adding academic records.
              </p>
              <Link
                href="/student/profile"
                className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Go to profile
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Academic details
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Keep your branch, CGPA, passing year, and backlog information up to
            date.
          </p>
        </div>
        <ErrorNotice retry={loadAll}>{loadError}</ErrorNotice>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Academic details
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Add your qualifications, scores, and backlog counts. Verification
            status is managed by eDCI.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={15} aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setDialogRecord(null)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Plus size={16} aria-hidden="true" />
            Add record
          </button>
        </div>
      </div>

      <ProfileCompletionCard completion={completion} />

      {academics.length === 0 ? (
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <EmptyState
            title="No academic records added yet. Add at least one qualification to complete your profile."
            action={() => setDialogRecord(null)}
            actionLabel="Add academic record"
          />
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {academics.map((record) => (
            <AcademicRecordCard
              key={record.id}
              record={record}
              onEdit={(selected) => setDialogRecord(selected)}
            />
          ))}
        </div>
      )}

      {dialogRecord !== undefined && (
        <AcademicFormDialog
          record={dialogRecord}
          onClose={() => setDialogRecord(undefined)}
          onSaved={handleSaved}
        />
      )}

      {notice && (
        <Notification dismiss={() => setNotice("")}>{notice}</Notification>
      )}
    </div>
  );
}
