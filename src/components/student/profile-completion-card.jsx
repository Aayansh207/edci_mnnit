import Link from "next/link";
import { ArrowRight, CheckCircle2, AlertCircle } from "lucide-react";
import { ACADEMICS_PATH } from "@/features/student/navigation";
import { Badge } from "@/components/shared/recruitment-ui";
import { FIELD_LABELS } from "@/features/student/profile-utils";

export default function ProfileCompletionCard({ completion }) {
  if (!completion) return null;

  const percentage = Math.max(
    0,
    Math.min(100, Number(completion.percentage) || 0)
  );
  const completed = Boolean(completion.completed);
  const missingFields = Array.isArray(completion.missingFields)
    ? completion.missingFields
    : [];
  const missingAcademics = missingFields.includes("academics");

  return (
    <section
      aria-label="Profile completion"
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Profile completion
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Complete all mandatory profile details and at least one academic
            record to apply for openings.
          </p>
        </div>
        <Badge tone={completed ? "green" : "amber"}>
          {completed ? (
            <>
              <CheckCircle2 size={14} aria-hidden="true" />
              {percentage}% Completed
            </>
          ) : (
            <>
              <AlertCircle size={14} aria-hidden="true" />
              {percentage}% completed
            </>
          )}
        </Badge>
      </div>

      {/* Progress Bar */}
      <div
        role="progressbar"
        aria-valuenow={percentage}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Profile completion percentage"
        className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            completed ? "bg-emerald-500" : "bg-indigo-600"
          }`}
          style={{ width: `${percentage}%` }}
        />
      </div>

      {!completed && missingFields.length > 0 && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Missing:</span>
            {missingFields.map((field) => (
              <span
                key={field}
                className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800"
              >
                {FIELD_LABELS[field] ?? field}
              </span>
            ))}
          </div>

          {missingAcademics && (
            <Link
              href={ACADEMICS_PATH}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:underline"
            >
              Add academic record
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
