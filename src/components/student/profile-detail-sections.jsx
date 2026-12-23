"use client";

import { GraduationCap, Mail, PencilLine } from "lucide-react";
import { OTHER_BRANCH_VALUE } from "@/features/student/profile-utils";

function DetailItem({ label, value, hint, badge }) {
  const isEmpty = !value;
  return (
    <div className="min-w-0">
      <dt className="flex flex-wrap items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500">
        <span>{label}</span>
        {badge}
      </dt>
      <dd
        className={`mt-1 break-words text-sm font-medium ${
          isEmpty ? "text-slate-400" : "text-slate-900"
        }`}
      >
        {isEmpty ? "Not added" : value}
      </dd>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function SectionCard({ title, description, icon: Icon, onEdit, editLabel, children }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600">
            <Icon size={18} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            <p className="mt-0.5 text-xs text-slate-500">{description}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
        >
          <PencilLine size={14} aria-hidden="true" />
          {editLabel}
        </button>
      </div>
      <dl className="mt-5 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
        {children}
      </dl>
    </section>
  );
}

function resolveBranchDisplay(profile, savedForm, branches) {
  if (savedForm.branchId === OTHER_BRANCH_VALUE && savedForm.customBranch) {
    return {
      value: savedForm.customBranch,
      hint: "Other / Miscellaneous (custom branch)",
    };
  }
  if (profile?.branch?.name) {
    return {
      value: profile.branch.code
        ? `${profile.branch.name} (${profile.branch.code})`
        : profile.branch.name,
      hint: "",
    };
  }
  const matched = branches.find((b) => b.id === savedForm.branchId);
  if (matched) {
    return {
      value: matched.code ? `${matched.name} (${matched.code})` : matched.name,
      hint: "",
    };
  }
  return { value: "", hint: "" };
}

export default function ProfileDetailSections({
  initialEmail = "",
  profile = null,
  savedForm,
  branches = [],
  onEdit,
}) {
  const isCreate = profile === null;
  const branchDisplay = resolveBranchDisplay(profile, savedForm, branches);
  const actionLabel = isCreate ? "Add details" : "Edit";

  return (
    <div className="grid grid-cols-1 gap-6">
      <SectionCard
        title="Contact"
        description="Account email stays fixed for sign-in. Update your reachable phone and secondary email anytime."
        icon={Mail}
        onEdit={() => onEdit("contact")}
        editLabel={actionLabel}
      >
        <DetailItem
          label="Primary email"
          value={initialEmail}
          badge={
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-slate-600">
              Account
            </span>
          }
        />
        <DetailItem
          label="Secondary email"
          value={savedForm.secondaryEmail}
          hint={savedForm.secondaryEmail ? "Optional contact email" : ""}
        />
        <DetailItem label="Full name" value={savedForm.fullName} />
        <DetailItem label="Phone number" value={savedForm.phone} />
      </SectionCard>

      <SectionCard
        title="Education"
        description="Academic identifiers used for eligibility matching across recruitment openings."
        icon={GraduationCap}
        onEdit={() => onEdit("education")}
        editLabel={actionLabel}
      >
        <DetailItem
          label="Enrollment number"
          value={savedForm.enrollmentNumber}
        />
        <DetailItem
          label="Course"
          value={savedForm.course}
          hint={savedForm.course ? "Program / degree" : ""}
        />
        <DetailItem
          label="Branch"
          value={branchDisplay.value}
          hint={branchDisplay.hint}
        />
        <DetailItem label="Batch year" value={savedForm.batchYear} />
        <DetailItem
          label="Current semester"
          value={
            savedForm.currentSemester
              ? `Semester ${savedForm.currentSemester}`
              : ""
          }
        />
      </SectionCard>
    </div>
  );
}
