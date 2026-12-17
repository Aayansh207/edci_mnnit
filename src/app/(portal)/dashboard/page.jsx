
import { requireUser } from "@/lib/auth";
import { ROLES, STAFF_ROLES } from "@/constants/roles";
import { redirect } from "next/navigation";

export default async function DashboardRedirect() {
  const user = await requireUser();

  if (STAFF_ROLES.includes(user.role)) redirect("/admin/dashboard");

  if (user.role === ROLES.STUDENT) {
    redirect("/student");
  }

  if (user.role === ROLES.STARTUP) {
    redirect("/startup");
  }

  redirect("/unauthorized");
}
