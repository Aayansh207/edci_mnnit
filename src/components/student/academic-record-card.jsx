import { AlertTriangle, CheckCircle2, Clock, Pencil } from "lucide-react";
import { Badge } from "@/components/shared/recruitment-ui";
import {
  formatAcademicScore,
  isUnknownGradeScale,
  QUALIFICATION_LABELS,
} from "@/features/student/academics-utils";

function verificationBadge(record) {
  if (record.isVerified || record.verificationStatus === "VERIFIED") {
    return (
      <Badge tone="green">
        <CheckCircle2 size={13} aria-hidden="true" />
        Verified
      </Badge>
    );
  }
  return (
    <Badge tone="gray">
      <Clock size={13} aria-hidden="true" />
      Pending verification
    </Badge>
  );
}

export default function AcademicRecordCard({ record, onEdit }) {
  const unknownScale = isUnknownGradeScale(record.gradeScale);
  const label = QUALIFICATION_LABELS[record.qualification] ?? record.qualification;

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-200">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-slate-900">{label}</h3>
            {verificationBadge(record)}
          </div>
          <p className="mt-1 text-sm font-medium text-slate-700">
            {record.institution}
          </p>
          <p className="text-xs text-slate-500">{record.boardOrUniversity}</p>
        </div>

        <button
          type="button"
          onClick={() => onEdit(record)}
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Pencil size={13} aria-hidden="true" />
          Edit
        </button>
      </div>

      {unknownScale && (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900"
        >
          <AlertTriangle size={14} className="shrink-0" aria-hidden="true" />
          <span>
            Grade scale is missing or unrecognized. Please edit this record and
            select CGPA or Percentage.
          </span>
        </div>
      )}

      <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 text-sm tabular-nums sm:grid-cols-4">
        <div>
          <dt className="text-xs text-slate-500">Passing year</dt>
          <dd className="mt-0.5 font-semibold text-slate-900">
            {record.passingYear ?? "—"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Score</dt>
          <dd className="mt-0.5 font-semibold text-slate-900">
            {formatAcademicScore(record.percentageOrCgpa, record.gradeScale)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Scale</dt>
          <dd className="mt-0.5 font-medium text-slate-700">
            {record.gradeScale === "CGPA_10"
              ? "10-point CGPA"
              : record.gradeScale === "PERCENT_100"
                ? "100-point %"
                : "Needs update"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Backlogs</dt>
          <dd className="mt-0.5 font-semibold text-slate-900">
            {record.backlogs ?? 0}
          </dd>
        </div>
      </dl>
    </article>
  );
}
