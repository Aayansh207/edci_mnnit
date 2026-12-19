import { ok, handleApiError } from "@/lib/api-response";
import { parseOptionalBody, parseUuidParam } from "@/lib/validation";
import { requireStudentContext } from "@/modules/auth";
import {
  withdrawStudentApplication,
  withdrawApplicationSchema,
} from "@/modules/applications";

export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  try {
    const { user, studentProfile } = await requireStudentContext();
    const applicationId = parseUuidParam(params?.id, "application id");
    const payload = await parseOptionalBody(request, withdrawApplicationSchema);

    const application = await withdrawStudentApplication({
      userId: user.id,
      studentId: studentProfile.id,
      applicationId,
      remarks: payload?.remarks ?? null,
    });
    return ok({ application });
  } catch (error) {
    return handleApiError(error);
  }
}
