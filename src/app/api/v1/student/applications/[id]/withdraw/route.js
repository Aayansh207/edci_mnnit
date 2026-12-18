import { ok, handleApiError } from "@/lib/api-response";
import { parseUuidParam } from "@/lib/validation";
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

    let remarks = null;
    try {
      const raw = await request.json();
      const parsed = withdrawApplicationSchema.parse(raw);
      remarks = parsed.remarks ?? null;
    } catch {
      // Allow empty body withdrawal requests while rejecting invalid JSON only if non-empty
    }

    const application = await withdrawStudentApplication({
      userId: user.id,
      studentId: studentProfile.id,
      applicationId,
      remarks,
    });
    return ok({ application });
  } catch (error) {
    return handleApiError(error);
  }
}
