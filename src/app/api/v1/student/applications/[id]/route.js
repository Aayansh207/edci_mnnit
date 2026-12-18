import { ok, handleApiError } from "@/lib/api-response";
import { parseUuidParam } from "@/lib/validation";
import { requireStudentContext } from "@/modules/auth";
import { getStudentApplicationById } from "@/modules/applications";

export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  try {
    const { studentProfile } = await requireStudentContext();
    const applicationId = parseUuidParam(params?.id, "application id");
    const application = await getStudentApplicationById({
      studentId: studentProfile.id,
      applicationId,
    });
    return ok({ application });
  } catch (error) {
    return handleApiError(error);
  }
}
