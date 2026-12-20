import { requireRole } from "@/lib/auth";
import { ROLES } from "@/constants/roles";
import StudentProfileView from "@/features/student/student-profile-view";

export default async function StudentProfilePage() {
  const user = await requireRole([ROLES.STUDENT]);

  return <StudentProfileView initialEmail={user.email ?? ""} />;
}
