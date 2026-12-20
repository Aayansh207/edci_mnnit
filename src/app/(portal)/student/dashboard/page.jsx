import { requireRole } from "@/lib/auth";
import { ROLES } from "@/constants/roles";
import StudentDashboardView from "@/features/student/student-dashboard-view";
import { IST_TIMEZONE } from "@/features/student/recruitment-utils";

export default async function StudentDashboardPage() {
  const user = await requireRole([ROLES.STUDENT]);
  const today = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: IST_TIMEZONE,
  }).format(new Date());

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Student overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Welcome back, {user.firstName || user.fullName || "Student"}
          </p>
        </div>
        <p className="text-sm text-slate-500">{today}</p>
      </div>

      <StudentDashboardView />
    </div>
  );
}
