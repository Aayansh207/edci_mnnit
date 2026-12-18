import { ADMIN_ROLES, ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { parseBody, parseUuidParam } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import {
  getAdminOpeningById,
  updateOpening,
  updateOpeningSchema,
} from "@/modules/openings";

export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  try {
    await requireApiRole(ADMIN_ROLES);
    const openingId = parseUuidParam(params?.id, "opening id");
    const opening = await getAdminOpeningById(openingId);
    return ok({ opening });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request, { params }) {
  try {
    const user = await requireApiRole([ROLES.ADMIN, ROLES.SUPER_ADMIN]);
    const openingId = parseUuidParam(params?.id, "opening id");
    const payload = await parseBody(request, updateOpeningSchema);
    const opening = await updateOpening({ openingId, userId: user.id, payload });
    return ok({ opening });
  } catch (error) {
    return handleApiError(error);
  }
}
