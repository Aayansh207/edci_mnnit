import { ADMIN_ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { parseBody } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import {
  bulkReviewApplications,
  bulkApplicationActionSchema,
} from "@/modules/applications";

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const user = await requireApiRole(ADMIN_ROLES);
    const payload = await parseBody(request, bulkApplicationActionSchema);
    const result = await bulkReviewApplications({
      user,
      applicationIds: payload.applicationIds,
      action: payload.action,
      remarks: payload.remarks,
    });
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
