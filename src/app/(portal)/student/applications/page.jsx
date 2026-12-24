import { StudentRecruitmentSection } from "@/features/student/student-portal";

export default function StudentApplicationsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Applications
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Track submissions and open a role to see its timeline.
        </p>
      </div>

      <StudentRecruitmentSection section="applications" />
    </div>
  );
}

