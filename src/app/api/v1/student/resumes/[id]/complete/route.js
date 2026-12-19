import { ok, handleApiError } from "@/lib/api-response";
import { parseBody, parseUuidParam } from "@/lib/validation";
import { requireStudentContext } from "@/modules/auth";
import {
  completeStudentResume,
  completeResumeSchema,
} from "@/modules/resumes";

export async function POST(request, { params }) {
  try {
    const { studentProfile } = await requireStudentContext();
    const resumeId = parseUuidParam(params?.id, "resume id");
    const payload = await parseBody(request, completeResumeSchema).catch(() => ({}));
    const result = await completeStudentResume({
      studentId: studentProfile.id,
      resumeId,
      isDefault: payload?.isDefault,
    });
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
