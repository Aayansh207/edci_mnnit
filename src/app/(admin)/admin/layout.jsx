import { requireRole } from "@/lib/auth";
import { STAFF_ROLES } from "@/constants/roles";
import Workspace from "@/features/admin/workspace";

export default async function AdminLayout({ children }) {
  const user = await requireRole(STAFF_ROLES);
  return (
    <Workspace account={{ id: user.id, name: user.fullName || user.email, role: user.role }}>
      {children}
    </Workspace>
  );
}
