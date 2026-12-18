import { ok, handleApiError } from "@/lib/api-response";
import { parseUuidParam } from "@/lib/validation";
import { requireStudentContext } from "@/modules/auth";
import { deleteStudentResume } from "@/modules/resumes";

export async function DELETE(_request, { params }) {
  try {
    const { studentProfile } = await requireStudentContext();
    const resumeId = parseUuidParam(params?.id, "resume id");
    const result = await deleteStudentResume(studentProfile.id, resumeId);
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
