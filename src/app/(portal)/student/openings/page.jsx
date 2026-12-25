import { StudentRecruitmentSection } from "@/features/student/student-portal";

export default function StudentOpeningsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Openings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Find a role and track the status of your application.
        </p>
      </div>

      <StudentRecruitmentSection section="openings" />
    </div>
  );
}

