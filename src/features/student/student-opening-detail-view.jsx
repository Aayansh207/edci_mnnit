"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import ProfileRequired from "@/components/student/profile-required";
import {
  ArrowUpRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Globe,
  IndianRupee,
  MapPin,
  Users,
} from "lucide-react";
import { requestJson } from "@/lib/api-client";
import { Action, Badge } from "@/components/shared/recruitment-ui";
import {
  ErrorNotice,
  LoadingRecords,
  Notification,
} from "@/components/shared/request-states";
import { ApplyOpeningDialog } from "@/components/student/apply-opening-dialog";
import {
  ApplicationStatusBadge,
  EligibilityBadge,
} from "@/components/student/eligibility-badge";
import {
  formatEnumLabel,
  formatIstDateTime,
} from "@/features/student/recruitment-utils";

function CriteriaItem({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-semibold text-slate-900">{value}</p>
    </div>
  );
}

export default function StudentOpeningDetailView({ openingId }) {
  const [opening, setOpening] = useState(null);
  const [eligibility, setEligibility] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [eligibilityError, setEligibilityError] = useState("");
  const [applyOpen, setApplyOpen] = useState(false);
  const [appliedApp, setAppliedApp] = useState(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      setEligibilityError("");

      try {
        const [openingResult, eligibilityResult] = await Promise.allSettled([
          requestJson(`v1/student/openings/${openingId}`, { signal }),
          requestJson(`v1/student/openings/${openingId}/eligibility`, { signal }),
        ]);

        if (signal?.aborted) return;

        if (openingResult.status === "rejected") {
          if (openingResult.reason?.name === "AbortError") return;
          setError(openingResult.reason);
          setOpening(null);
          return;
        }

        const loadedOpening = openingResult.value?.data?.opening || null;
        setOpening(loadedOpening);

        if (eligibilityResult.status === "fulfilled") {
          setEligibility(eligibilityResult.value?.data || null);
        } else if (eligibilityResult.reason?.name !== "AbortError") {
          setEligibility(loadedOpening?.eligibility || null);
          setEligibilityError(
            eligibilityResult.reason?.message ||
              "Could not refresh live eligibility status."
          );
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [openingId]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (loading) return <LoadingRecords />;
  if (error?.details?.profileRequired) return <ProfileRequired />;
  if (error) return <ErrorNotice retry={() => load()}>{error.message}</ErrorNotice>;
  if (!opening) return <ErrorNotice retry={() => load()}>Opening not found.</ErrorNotice>;

  const effectiveEligibility = eligibility || opening.eligibility || null;
  const eligibilityStatus = effectiveEligibility?.status;
  const eligibilityReasons = effectiveEligibility?.reasons || [];
  const existingApplication = opening.application || appliedApp;
  const isAccepting =
    effectiveEligibility?.isAcceptingApplications ??
    (opening.status === "PUBLISHED" &&
      new Date(opening.deadline).getTime() > Date.now());
  const canApply =
    !existingApplication &&
    isAccepting &&
    eligibilityStatus !== "INELIGIBLE";

  const semesterRange =
    opening.minSemester != null && opening.maxSemester != null
      ? `Sem ${opening.minSemester} – ${opening.maxSemester}`
      : opening.minSemester != null
        ? `Sem ${opening.minSemester}+`
        : opening.maxSemester != null
          ? `Up to Sem ${opening.maxSemester}`
          : "All semesters";

  const branches = opening.eligibleBranches || [];
  const batchYears = opening.eligibleBatchYears || [];

  async function handleApplied(application) {
    setApplyOpen(false);
    setAppliedApp(application);
    setNotice(`Applied to ${opening.title}.`);
    await load();
  }

  return (
    <div className="space-y-6">
      {notice && <Notification dismiss={() => setNotice("")}>{notice}</Notification>}

      {appliedApp?.id && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 size={18} className="text-emerald-600" />
            Application submitted for {opening.title}.
          </span>
          <Link
            href={`/student/applications/${appliedApp.id}`}
            className="inline-flex items-center gap-1 font-semibold text-emerald-800 underline hover:text-emerald-950"
          >
            View application
            <ArrowUpRight size={15} />
          </Link>
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="blue">{formatEnumLabel(opening.employmentType)}</Badge>
              <Badge tone="gray">{formatEnumLabel(opening.workMode)}</Badge>
              {effectiveEligibility && (
                <EligibilityBadge status={eligibilityStatus} />
              )}
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {opening.title}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                <Building2 size={15} className="text-slate-400" />
                {opening.company?.name || "—"}
              </span>
              {(opening.location || opening.company?.location) && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={15} className="text-slate-400" />
                  {opening.location || opening.company?.location}
                </span>
              )}
              {opening.compensation && (
                <span className="inline-flex items-center gap-1.5">
                  <IndianRupee size={15} className="text-slate-400" />
                  {opening.compensation}
                </span>
              )}
              {opening.vacancies != null && (
                <span className="inline-flex items-center gap-1.5">
                  <Users size={15} className="text-slate-400" />
                  {opening.vacancies}{" "}
                  {opening.vacancies === 1 ? "vacancy" : "vacancies"}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {existingApplication ? (
              <Link
                href={`/student/applications/${existingApplication.id}`}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-4 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                <ApplicationStatusBadge status={existingApplication.status} />
                View application
                <ArrowUpRight size={15} />
              </Link>
            ) : canApply && effectiveEligibility?.snapshot?.student?.academicRecordId === null ? (
              <Link href="/student/academics" className="font-semibold text-indigo-700 hover:underline">
                Add academic records to apply
              </Link>
            ) : canApply ? (
              <Action onClick={() => setApplyOpen(true)}>Apply now</Action>
            ) : (
              <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">
                {!isAccepting
                  ? "Applications closed"
                  : "Not eligible to apply"}
              </span>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 text-sm text-slate-600">
          <CalendarClock size={16} className="text-indigo-600" />
          <span className="font-medium text-slate-800">Deadline:</span>
          <span>{formatIstDateTime(opening.deadline)}</span>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            Eligibility evaluation
          </h2>
          {effectiveEligibility && (
            <EligibilityBadge status={eligibilityStatus} />
          )}
        </div>

        {eligibilityError && (
          <div className="mt-3">
            <ErrorNotice retry={() => load()}>{eligibilityError}</ErrorNotice>
          </div>
        )}

        {eligibilityReasons.length > 0 ? (
          <ul
            className={`mt-4 list-disc space-y-1.5 rounded-xl p-4 pl-8 text-sm ${
              eligibilityStatus === "INELIGIBLE"
                ? "bg-rose-50 text-rose-900"
                : eligibilityStatus === "NEEDS_REVIEW"
                  ? "bg-amber-50 text-amber-900"
                  : "bg-emerald-50 text-emerald-900"
            }`}
          >
            {eligibilityReasons.map((reason, index) => (
              <li key={index}>{reason}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-600">
            {eligibilityStatus === "ELIGIBLE"
              ? "You meet all listed eligibility criteria for this opening."
              : "No additional eligibility notes were returned by the server."}
          </p>
        )}

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <CriteriaItem
            label="Minimum CGPA"
            value={opening.minCgpa != null ? opening.minCgpa : "No minimum"}
          />
          <CriteriaItem
            label="Max backlogs"
            value={
              opening.maxBacklogs != null ? opening.maxBacklogs : "No limit"
            }
          />
          <CriteriaItem label="Semester" value={semesterRange} />
          <CriteriaItem
            label="Eligible batches"
            value={batchYears.length > 0 ? batchYears.join(", ") : "All batches"}
          />
        </div>

        <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
          <p className="text-xs font-medium text-slate-500">Eligible branches</p>
          <p className="mt-1 text-sm font-medium text-slate-900">
            {branches.length > 0
              ? branches.map((b) => (b.code ? `${b.name} (${b.code})` : b.name)).join(", ")
              : "All active branches"}
          </p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Role description
            </h2>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
              {opening.description || "No description provided."}
            </p>
          </div>

          {opening.responsibilities && (
            <div className="border-t border-slate-100 pt-5">
              <h2 className="text-base font-semibold text-slate-900">
                Responsibilities
              </h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {opening.responsibilities}
              </p>
            </div>
          )}

          {opening.qualifications && (
            <div className="border-t border-slate-100 pt-5">
              <h2 className="text-base font-semibold text-slate-900">
                Qualifications
              </h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {opening.qualifications}
              </p>
            </div>
          )}

          {opening.additionalInstructions && (
            <div className="border-t border-slate-100 pt-5">
              <h2 className="text-base font-semibold text-slate-900">
                Additional instructions
              </h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {opening.additionalInstructions}
              </p>
            </div>
          )}
        </section>

        <section className="h-fit space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">
            About {opening.company?.name || "the company"}
          </h2>
          {opening.company?.industry && (
            <p className="text-xs font-medium text-indigo-700">
              {opening.company.industry}
            </p>
          )}
          {opening.company?.description ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
              {opening.company.description}
            </p>
          ) : (
            <p className="text-sm text-slate-500">
              Company overview is not available yet.
            </p>
          )}
          {opening.company?.website && (
            <a
              href={opening.company.website}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 hover:underline"
            >
              <Globe size={15} />
              Visit website
            </a>
          )}
        </section>
      </div>

      {applyOpen && (
        <ApplyOpeningDialog
          opening={{
            ...opening,
            eligibility: effectiveEligibility,
          }}
          onClose={() => setApplyOpen(false)}
          onApplied={handleApplied}
        />
      )}
    </div>
  );
}
