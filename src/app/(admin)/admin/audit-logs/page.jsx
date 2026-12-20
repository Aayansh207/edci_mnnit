import { ROLES } from "@/constants/roles";
import { requireRole } from "@/lib/auth";
import AuditLogs from "@/features/admin/audit-logs";

export default async function AuditPage() {
  await requireRole([ROLES.ADMIN, ROLES.SUPER_ADMIN]);
  return <AuditLogs />;
}
