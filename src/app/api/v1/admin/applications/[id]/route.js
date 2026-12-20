import { ADMIN_ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { parseUuidParam } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import { getAdminApplicationById } from "@/modules/applications";

export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  try {
    const user = await requireApiRole(ADMIN_ROLES);
    const applicationId = parseUuidParam(params?.id, "application id");
    const application = await getAdminApplicationById({
      applicationId,
      role: user.role,
    });
    return ok({ application });
  } catch (error) {
    return handleApiError(error);
  }
}
