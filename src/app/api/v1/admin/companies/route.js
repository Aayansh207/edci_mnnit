import { ADMIN_ROLES, ROLES } from "@/constants/roles";
import { ok, created, handleApiError } from "@/lib/api-response";
import { parseBody, parseQuery } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import {
  listAdminCompanies,
  createCompany,
  createCompanySchema,
  listCompaniesQuerySchema,
} from "@/modules/companies";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const user = await requireApiRole(ADMIN_ROLES);
    const query = parseQuery(request.nextUrl.searchParams, listCompaniesQuerySchema);
    const page = await listAdminCompanies(query, user.role);
    return ok(page);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const user = await requireApiRole([ROLES.ADMIN, ROLES.SUPER_ADMIN]);
    const payload = await parseBody(request, createCompanySchema);
    const company = await createCompany({ userId: user.id, payload });
    return created({ company });
  } catch (error) {
    return handleApiError(error);
  }
}
