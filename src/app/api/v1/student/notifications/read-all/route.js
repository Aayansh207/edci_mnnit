import { ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { requireApiRole } from "@/modules/auth";
import { markAllNotificationsAsRead } from "@/modules/notifications";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const user = await requireApiRole([ROLES.STUDENT]);
    const result = await markAllNotificationsAsRead(user.id);
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
