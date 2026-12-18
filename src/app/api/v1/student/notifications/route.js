import { ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { parseQuery } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import {
  listStudentNotifications,
  listStudentNotificationsQuerySchema,
} from "@/modules/notifications";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const user = await requireApiRole([ROLES.STUDENT]);
    const query = parseQuery(
      request.nextUrl.searchParams,
      listStudentNotificationsQuerySchema
    );
    const result = await listStudentNotifications({ userId: user.id, query });
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
