import { ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { parseBody, parseUuidParam } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import {
  overrideApplicationEligibility,
  eligibilityOverrideSchema,
} from "@/modules/applications";

export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  try {
    const user = await requireApiRole([ROLES.ADMIN, ROLES.SUPER_ADMIN]);
    const applicationId = parseUuidParam(params?.id, "application id");
    const payload = await parseBody(request, eligibilityOverrideSchema);
    const application = await overrideApplicationEligibility({
      applicationId,
      user,
      eligibilityStatus: payload.eligibilityStatus,
      reason: payload.reason,
    });
    return ok({ application });
  } catch (error) {
    return handleApiError(error);
  }
}
