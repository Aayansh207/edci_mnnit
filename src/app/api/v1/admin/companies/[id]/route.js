import { ADMIN_ROLES, ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { parseBody, parseUuidParam } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import {
  getAdminCompanyById,
  updateCompany,
  updateCompanySchema,
} from "@/modules/companies";

export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  try {
    const user = await requireApiRole(ADMIN_ROLES);
    const companyId = parseUuidParam(params?.id, "company id");
    const company = await getAdminCompanyById(companyId, user.role);
    return ok({ company });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request, { params }) {
  try {
    const user = await requireApiRole([ROLES.ADMIN, ROLES.SUPER_ADMIN]);
    const companyId = parseUuidParam(params?.id, "company id");
    const payload = await parseBody(request, updateCompanySchema);
    const company = await updateCompany({ companyId, userId: user.id, payload });
    return ok({ company });
  } catch (error) {
    return handleApiError(error);
  }
}
