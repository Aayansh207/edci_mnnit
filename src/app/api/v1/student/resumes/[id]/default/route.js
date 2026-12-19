import { ok, handleApiError } from "@/lib/api-response";
import { parseUuidParam } from "@/lib/validation";
import { requireStudentContext } from "@/modules/auth";
import { setDefaultStudentResume } from "@/modules/resumes";

export async function PATCH(_request, { params }) {
  try {
    const { studentProfile } = await requireStudentContext();
    const resumeId = parseUuidParam(params?.id, "resume id");
    const result = await setDefaultStudentResume(studentProfile.id, resumeId);
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
