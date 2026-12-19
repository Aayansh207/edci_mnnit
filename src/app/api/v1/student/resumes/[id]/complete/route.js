import { ok, handleApiError } from "@/lib/api-response";
import { parseBody, parseUuidParam } from "@/lib/validation";
import { requireStudentContext } from "@/modules/auth";
import {
  completeResume,
  completeResumeSchema,
} from "@/modules/resumes";

export async function POST(request, { params }) {
  try {
    const { studentProfile } = await requireStudentContext();
    const resumeId = parseUuidParam(params?.id, "resume id");
    const payload = request?.body ? await parseBody(request, completeResumeSchema) : {};
    const resume = await completeResume(resumeId, studentProfile, payload.isDefault);
    return ok({ resume });
  } catch (error) {
    return handleApiError(error);
  }
}
