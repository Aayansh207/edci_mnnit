import { StudentRecruitmentSection } from "@/features/student/student-portal";

export default function StudentInterviewsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Interviews
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Review each round, meeting link and in-person venue.
        </p>
      </div>

      <StudentRecruitmentSection section="interviews" />
    </div>
  );
}
