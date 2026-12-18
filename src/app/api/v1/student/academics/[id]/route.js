import { ok, handleApiError } from "@/lib/api-response";
import { parseBody, parseUuidParam } from "@/lib/validation";
import { requireStudentContext } from "@/modules/auth";
import {
  updateStudentAcademic,
  updateAcademicSchema,
} from "@/modules/students";

export async function PATCH(request, { params }) {
  try {
    const { studentProfile } = await requireStudentContext();
    const academicId = parseUuidParam(params?.id, "academic id");
    const payload = await parseBody(request, updateAcademicSchema);
    const academic = await updateStudentAcademic(
      studentProfile.id,
      academicId,
      payload
    );
    return ok({ academic });
  } catch (error) {
    return handleApiError(error);
  }
}
