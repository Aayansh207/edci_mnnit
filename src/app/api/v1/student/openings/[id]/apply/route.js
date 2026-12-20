import { created, handleApiError } from "@/lib/api-response";
import { parseBody, parseUuidParam } from "@/lib/validation";
import { requireStudentContext } from "@/modules/auth";
import { applyToOpening, applyToOpeningSchema } from "@/modules/applications";

export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  try {
    const { user, studentProfile } = await requireStudentContext();
    const openingId = parseUuidParam(params?.id, "opening id");
    const payload = await parseBody(request, applyToOpeningSchema);
    const application = await applyToOpening({
      user,
      studentProfile,
      openingId,
      resumeId: payload.resumeId,
    });
    return created({ application });
  } catch (error) {
    return handleApiError(error);
  }
}
