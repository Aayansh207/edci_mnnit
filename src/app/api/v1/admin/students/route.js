import { ADMIN_ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { parseQuery } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import {
  adminListStudentsQuerySchema,
  listAdminStudents,
} from "@/modules/students";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    await requireApiRole(ADMIN_ROLES);
    const query = parseQuery(
      request.nextUrl.searchParams,
      adminListStudentsQuerySchema
    );
    const result = await listAdminStudents(query);
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
