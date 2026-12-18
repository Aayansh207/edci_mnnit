import { ADMIN_ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { parseBody, parseUuidParam } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import { verifyApplication, verifyApplicationSchema } from "@/modules/applications";

export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  try {
    const user = await requireApiRole(ADMIN_ROLES);
    const applicationId = parseUuidParam(params?.id, "application id");
    const payload = await parseBody(request, verifyApplicationSchema);
    const application = await verifyApplication({
      applicationId,
      user,
      outcome: payload.outcome,
      remarks: payload.remarks,
    });
    return ok({ application });
  } catch (error) {
    return handleApiError(error);
  }
}
