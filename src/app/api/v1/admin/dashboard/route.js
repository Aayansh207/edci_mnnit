import { ADMIN_ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { requireApiRole } from "@/modules/auth";
import { getAdminDashboardSummary } from "@/modules/applications";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireApiRole(ADMIN_ROLES);
    const summary = await getAdminDashboardSummary(user.role);
    return ok(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
