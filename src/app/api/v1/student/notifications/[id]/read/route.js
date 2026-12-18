import { ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { parseUuidParam } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import { markNotificationAsRead } from "@/modules/notifications";

export const dynamic = "force-dynamic";

export async function PATCH(_request, { params }) {
  try {
    const user = await requireApiRole([ROLES.STUDENT]);
    const notificationId = parseUuidParam(params?.id, "notification id");
    const result = await markNotificationAsRead({
      userId: user.id,
      notificationId,
    });
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
