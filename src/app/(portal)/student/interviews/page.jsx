import { StudentRecruitmentSection } from "@/features/student/student-portal";

export default function StudentInterviewsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Interviews
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          View interview rounds, dates, mode, venue or meeting links, and
          instructions.
        </p>
      </div>

      <StudentRecruitmentSection section="interviews" />
    </div>
  );
}
