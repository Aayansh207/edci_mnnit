import { ADMIN_ROLES } from "@/constants/roles";
import { ok, created, handleApiError } from "@/lib/api-response";
import { parseBody, parseQuery } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import {
  listAdminInterviews,
  createInterview,
  createInterviewSchema,
  listAdminInterviewsQuerySchema,
} from "@/modules/interviews";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const user = await requireApiRole(ADMIN_ROLES);
    const query = parseQuery(request.nextUrl.searchParams, listAdminInterviewsQuerySchema);
    const page = await listAdminInterviews({ role: user.role, query });
    return ok(page);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const user = await requireApiRole(ADMIN_ROLES);
    const payload = await parseBody(request, createInterviewSchema);
    const interview = await createInterview({ user, payload });
    return created({ interview });
  } catch (error) {
    return handleApiError(error);
  }
}
