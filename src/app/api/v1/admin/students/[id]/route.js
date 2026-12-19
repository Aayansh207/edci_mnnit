import { ADMIN_ROLES, ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { parseBody, parseUuidParam } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import {
  adminUpdateStudentSchema,
  getAdminStudentById,
  updateAdminStudentProfile,
} from "@/modules/students";

export async function GET(_request, { params }) {
  try {
    await requireApiRole(ADMIN_ROLES);
    const studentProfileId = parseUuidParam(params?.id, "student profile id");
    const student = await getAdminStudentById(studentProfileId);
    return ok({ student });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request, { params }) {
  try {
    const actor = await requireApiRole([ROLES.ADMIN, ROLES.SUPER_ADMIN]);
    const studentProfileId = parseUuidParam(params?.id, "student profile id");
    const payload = await parseBody(request, adminUpdateStudentSchema);
    const result = await updateAdminStudentProfile({
      actorId: actor.id,
      studentProfileId,
      payload,
    });
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
