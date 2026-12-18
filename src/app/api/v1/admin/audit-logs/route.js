import { ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { parseQuery } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import { listAuditLogs, listAuditLogsQuerySchema } from "@/modules/audit";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    await requireApiRole([ROLES.ADMIN, ROLES.SUPER_ADMIN]);
    const query = parseQuery(request.nextUrl.searchParams, listAuditLogsQuerySchema);
    const result = await listAuditLogs(query);
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
