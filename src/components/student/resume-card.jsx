import {
  CheckCircle2,
  ExternalLink,
  FileText,
  RefreshCw,
  Star,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/shared/recruitment-ui";
import {
  formatFileSize,
  formatUploadDate,
  isSignedUrlExpired,
} from "@/features/student/resumes-utils";

export default function ResumeCard({
  resume,
  busyId,
  onSetDefault,
  onRequestDelete,
  onRefreshLinks,
}) {
  const isBusy = busyId === resume.id;
  const expired = isSignedUrlExpired(resume.downloadUrlExpiresAt);
  const originalName = resume.file?.originalName ?? "Resume.pdf";
  const sizeBytes = resume.file?.sizeBytes ?? 0;

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-200">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600">
            <FileText size={19} aria-hidden="true" />
          </span>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-base font-semibold text-slate-900">
                {resume.title}
              </h3>
              {resume.isDefault && (
                <Badge tone="green">
                  <CheckCircle2 size={13} aria-hidden="true" />
                  Default
                </Badge>
              )}
              {resume.status === "READY" && !resume.isDefault && (
                <Badge tone="gray">Ready</Badge>
              )}
            </div>

            <p className="mt-1 truncate text-sm text-slate-600">
              {originalName}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {formatFileSize(sizeBytes)} · Uploaded{" "}
              {formatUploadDate(resume.createdAt)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {resume.downloadUrl && !expired ? (
            <a
              href={resume.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink size={13} aria-hidden="true" />
              Open / Download
            </a>
          ) : (
            <button
              type="button"
              onClick={onRefreshLinks}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            >
              <RefreshCw size={13} aria-hidden="true" />
              Refresh link
            </button>
          )}

          {!resume.isDefault && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onSetDefault(resume)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isBusy ? (
                <RefreshCw size={13} className="animate-spin" />
              ) : (
                <Star size={13} aria-hidden="true" />
              )}
              Set default
            </button>
          )}

          <button
            type="button"
            disabled={isBusy}
            onClick={() => onRequestDelete(resume)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 size={13} aria-hidden="true" />
            Delete
          </button>
        </div>
      </div>
    </article>
  );
}
