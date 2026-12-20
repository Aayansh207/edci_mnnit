import { ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { parseUuidParam } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import { transitionOpeningStatus, OPENING_STATUSES } from "@/modules/openings";

export const dynamic = "force-dynamic";

export async function POST(_request, { params }) {
  try {
    const user = await requireApiRole([ROLES.ADMIN, ROLES.SUPER_ADMIN]);
    const openingId = parseUuidParam(params?.id, "opening id");
    const opening = await transitionOpeningStatus({
      openingId,
      userId: user.id,
      targetStatus: OPENING_STATUSES.PUBLISHED,
    });
    return ok({ opening });
  } catch (error) {
    return handleApiError(error);
  }
}
