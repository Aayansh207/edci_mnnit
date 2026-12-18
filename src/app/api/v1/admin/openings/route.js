import { ADMIN_ROLES, ROLES } from "@/constants/roles";
import { ok, created, handleApiError } from "@/lib/api-response";
import { parseBody, parseQuery } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import {
  listAdminOpenings,
  createOpening,
  createOpeningSchema,
  listAdminOpeningsQuerySchema,
} from "@/modules/openings";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    await requireApiRole(ADMIN_ROLES);
    const query = parseQuery(request.nextUrl.searchParams, listAdminOpeningsQuerySchema);
    const page = await listAdminOpenings(query);
    return ok(page);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const user = await requireApiRole([ROLES.ADMIN, ROLES.SUPER_ADMIN]);
    const payload = await parseBody(request, createOpeningSchema);
    const opening = await createOpening({ userId: user.id, payload });
    return created({ opening });
  } catch (error) {
    return handleApiError(error);
  }
}
