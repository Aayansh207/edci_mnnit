import { requireRole } from "@/lib/auth";
import { ROLES } from "@/constants/roles";
import StudentPortal from "@/features/student/student-portal";

export default async function StudentDashboard() {
  const user = await requireRole([ROLES.STUDENT]);

  return (
    <StudentPortal
      account={{
        id: user.id,
        name: user.fullName || user.firstName || user.email,
        email: user.email,
      }}
    />
  );
}
