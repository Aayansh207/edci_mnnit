import { requireRole } from "@/lib/auth";
import { ROLES } from "@/constants/roles";
import StudentShell from "@/components/student/student-shell";

export default async function StudentLayout({ children }) {
  const user = await requireRole([ROLES.STUDENT]);

  return <StudentShell user={user}>{children}</StudentShell>;
}

