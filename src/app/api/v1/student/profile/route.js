import { ROLES } from "@/constants/roles";
import { ok, handleApiError } from "@/lib/api-response";
import { parseBody } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import {
  getStudentProfile,
  upsertStudentProfile,
  updateStudentProfileSchema,
} from "@/modules/students";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireApiRole([ROLES.STUDENT]);
    const result = await getStudentProfile(user.id);
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request) {
  try {
    const user = await requireApiRole([ROLES.STUDENT]);
    const payload = await parseBody(request, updateStudentProfileSchema);
    const result = await upsertStudentProfile(user.id, payload);
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
