import { StudentRecruitmentSection } from "@/features/student/student-portal";

export default function StudentOpeningsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Published openings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Browse available opportunities and view server-calculated eligibility.
        </p>
      </div>

      <StudentRecruitmentSection section="openings" />
    </div>
  );
}

