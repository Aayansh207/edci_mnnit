"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, RefreshCw, Trash2, UserCheck } from "lucide-react";
import { ApiError, requestJson } from "@/lib/api-client";
import { Dialog } from "@/components/shared/recruitment-ui";
import {
  EmptyState,
  ErrorNotice,
  LoadingRecords,
  Notification,
} from "@/components/shared/request-states";
import ResumeUploadPanel from "@/components/student/resume-upload-panel";
import ResumeCard from "@/components/student/resume-card";

export default function StudentResumesView() {
  const [resumes, setResumes] = useState([]);
  const [missingProfile, setMissingProfile] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [cleanupNotice, setCleanupNotice] = useState("");
  const [notice, setNotice] = useState("");

  const [busyId, setBusyId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const requestIdRef = useRef(0);

  const loadResumes = useCallback(async ({ silent = false } = {}) => {
    const reqId = ++requestIdRef.current;
    if (!silent) {
      setLoading(true);
      setLoadError("");
    }
    setMissingProfile(false);

    try {
      const response = await requestJson("v1/student/resumes");
      if (reqId !== requestIdRef.current) return;
      const list = Array.isArray(response?.data?.resumes)
        ? response.data.resumes
        : [];
      setResumes(list);
    } catch (error) {
      if (reqId !== requestIdRef.current) return;
      if (error instanceof ApiError && error.status === 404) {
        setMissingProfile(true);
        setResumes([]);
      } else {
        const message =
          error instanceof ApiError
            ? error.message
            : "Could not load your résumés. Please retry.";
        if (silent) {
          setActionError(message);
        } else {
          setLoadError(message);
        }
      }
    } finally {
      if (!silent && reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadResumes();
    return () => {
      requestIdRef.current += 1;
    };
  }, [loadResumes]);

  async function handleUploaded() {
    setActionError("");
    setNotice("Résumé uploaded and ready for applications.");
    await loadResumes({ silent: true });
  }

  async function handleSetDefault(resume) {
    if (busyId) return;
    setActionError("");
    setBusyId(resume.id);

    try {
      await requestJson(`v1/student/resumes/${resume.id}/default`, {
        method: "PATCH",
      });
      setNotice(`"${resume.title}" is now your default résumé.`);
      await loadResumes({ silent: true });
    } catch (error) {
      setActionError(
        error instanceof ApiError
          ? error.message
          : "Could not update default résumé. Please retry."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || busyId) return;
    const target = deleteTarget;
    setActionError("");
    setCleanupNotice("");
    setBusyId(target.id);

    try {
      const response = await requestJson(`v1/student/resumes/${target.id}`, {
        method: "DELETE",
      });
      setDeleteTarget(null);
      if (response?.data?.cleanupPending) {
        setCleanupNotice(
          `"${target.title}" was removed from your active résumés. Background storage cleanup is pending.`
        );
      } else {
        setNotice(`"${target.title}" was deleted.`);
      }
      await loadResumes({ silent: true });
    } catch (error) {
      setDeleteTarget(null);
      if (error instanceof ApiError && error.status === 409) {
        setActionError(
          `Cannot delete "${target.title}" because it is already attached to one or more applications.`
        );
      } else {
        setActionError(
          error instanceof ApiError
            ? error.message
            : "Could not delete this résumé. Please retry."
        );
      }
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return <LoadingRecords />;
  }

  if (missingProfile) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Résumés
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Upload private PDF résumés and choose your default version.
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
                You need a saved student profile before uploading résumés.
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
            Résumés
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Upload private PDF résumés and choose your default version.
          </p>
        </div>
        <ErrorNotice retry={() => loadResumes()}>{loadError}</ErrorNotice>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Résumés
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Upload private PDF résumés, select your default version, and open
            short-lived authorized downloads.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadResumes({ silent: true })}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw size={15} aria-hidden="true" />
          Refresh links
        </button>
      </div>

      {actionError && (
        <ErrorNotice dismiss={() => setActionError("")}>
          {actionError}
        </ErrorNotice>
      )}

      {cleanupNotice && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          {cleanupNotice}
        </div>
      )}

      <ResumeUploadPanel
        onUploaded={handleUploaded}
        hasExistingResumes={resumes.length > 0}
      />

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Uploaded versions ({resumes.length})
          </h2>
        </div>

        {resumes.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <EmptyState title="No ready résumés uploaded yet. Upload a PDF above to start applying." />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {resumes.map((resume) => (
              <ResumeCard
                key={resume.id}
                resume={resume}
                busyId={busyId}
                onSetDefault={handleSetDefault}
                onRequestDelete={(target) => setDeleteTarget(target)}
                onRefreshLinks={() => loadResumes({ silent: true })}
              />
            ))}
          </div>
        )}
      </section>

      {deleteTarget && (
        <Dialog
          title="Delete résumé?"
          close={busyId ? () => {} : () => setDeleteTarget(null)}
        >
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Are you sure you want to delete{" "}
              <strong className="text-slate-900">{deleteTarget.title}</strong> (
              {deleteTarget.file?.originalName ?? "PDF"})?
              {deleteTarget.isDefault
                ? " If you have another version, the server will promote a new default."
                : ""}
            </p>
            <p className="text-xs text-slate-500">
              Résumés already attached to submitted applications cannot be
              deleted.
            </p>
            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => setDeleteTarget(null)}
                className="inline-flex min-h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={handleConfirmDelete}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {busyId ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <Trash2 size={14} aria-hidden="true" />
                )}
                Delete résumé
              </button>
            </div>
          </div>
        </Dialog>
      )}

      {notice && (
        <Notification dismiss={() => setNotice("")}>{notice}</Notification>
      )}
    </div>
  );
}
