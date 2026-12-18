import { ADMIN_ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { parseQuery } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import {
  listAdminApplications,
  listAdminApplicationsQuerySchema,
} from "@/modules/applications";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const user = await requireApiRole(ADMIN_ROLES);
    const query = parseQuery(request.nextUrl.searchParams, listAdminApplicationsQuerySchema);
    const page = await listAdminApplications({ role: user.role, query });
    return ok(page);
  } catch (error) {
    return handleApiError(error);
  }
}
