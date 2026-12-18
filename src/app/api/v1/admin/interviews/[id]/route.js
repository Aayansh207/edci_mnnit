import { ADMIN_ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { parseBody, parseUuidParam } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import {
  getAdminInterviewById,
  updateInterview,
  updateInterviewSchema,
} from "@/modules/interviews";

export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  try {
    const user = await requireApiRole(ADMIN_ROLES);
    const interviewId = parseUuidParam(params?.id, "interview id");
    const interview = await getAdminInterviewById({ interviewId, role: user.role });
    return ok({ interview });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request, { params }) {
  try {
    const user = await requireApiRole(ADMIN_ROLES);
    const interviewId = parseUuidParam(params?.id, "interview id");
    const payload = await parseBody(request, updateInterviewSchema);
    const interview = await updateInterview({ interviewId, user, payload });
    return ok({ interview });
  } catch (error) {
    return handleApiError(error);
  }
}
