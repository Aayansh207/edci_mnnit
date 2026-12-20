import { ADMIN_ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { parseBody, parseUuidParam } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import {
  updateApplicationStatus,
  updateApplicationStatusSchema,
} from "@/modules/applications";

export const dynamic = "force-dynamic";

export async function PATCH(request, { params }) {
  try {
    const user = await requireApiRole(ADMIN_ROLES);
    const applicationId = parseUuidParam(params?.id, "application id");
    const payload = await parseBody(request, updateApplicationStatusSchema);
    const application = await updateApplicationStatus({
      applicationId,
      user,
      targetStatus: payload.status,
      remarks: payload.remarks,
    });
    return ok({ application });
  } catch (error) {
    return handleApiError(error);
  }
}
