import { ROLES } from "@/constants/roles";
import { created, handleApiError } from "@/lib/api-response";
import { parseBody, parseUuidParam } from "@/lib/validation";
import { requireApiRole } from "@/modules/auth";
import {
  addInterviewFeedback,
  createInterviewFeedbackSchema,
} from "@/modules/interviews";

export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  try {
    const user = await requireApiRole([ROLES.ADMIN, ROLES.SUPER_ADMIN]);
    const interviewId = parseUuidParam(params?.id, "interview id");
    const payload = await parseBody(request, createInterviewFeedbackSchema);
    const feedback = await addInterviewFeedback({ interviewId, user, payload });
    return created({ feedback });
  } catch (error) {
    return handleApiError(error);
  }
}
