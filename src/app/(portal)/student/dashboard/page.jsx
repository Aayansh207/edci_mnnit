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
    <StudentDashboardView
      name={user.firstName || user.fullName || "Student"}
      today={today}
    />
  );
}
