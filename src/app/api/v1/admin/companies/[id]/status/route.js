import { ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { parseBody, parseUuidParam } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import { updateCompanyStatus, updateCompanyStatusSchema } from "@/modules/companies";

export const dynamic = "force-dynamic";

export async function PATCH(request, { params }) {
  try {
    const user = await requireApiRole([ROLES.ADMIN, ROLES.SUPER_ADMIN]);
    const companyId = parseUuidParam(params?.id, "company id");
    const payload = await parseBody(request, updateCompanyStatusSchema);
    const company = await updateCompanyStatus({
      companyId,
      userId: user.id,
      status: payload.status,
    });
    return ok({ company });
  } catch (error) {
    return handleApiError(error);
  }
}
