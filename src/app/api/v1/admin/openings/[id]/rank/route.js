import { ADMIN_ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { parseOptionalBody, parseUuidParam } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import { rankOpeningApplications, rankOpeningApplicationsSchema } from "@/modules/ranking";

export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  try {
    const user = await requireApiRole(ADMIN_ROLES);
    const openingId = parseUuidParam(params?.id, "opening id");
    const options = await parseOptionalBody(request, rankOpeningApplicationsSchema);
    const result = await rankOpeningApplications({
      openingId,
      userRole: user.role,
      options,
    });
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
