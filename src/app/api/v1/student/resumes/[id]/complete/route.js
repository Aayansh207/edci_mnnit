import { handleApiError, ok } from "@/lib/api-response";
import { parseUuidParam } from "@/lib/validation";
import { requireStudentContext } from "@/modules/auth";
import { completeResume } from "@/modules/resumes";

export async function POST(_request, { params }) {
  try {
    const { studentProfile } = await requireStudentContext();
    const resume = await completeResume(parseUuidParam(params.id), studentProfile);
    return ok({ resume });
  } catch (error) {
    return handleApiError(error);
  }
}
