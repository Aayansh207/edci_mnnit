import { ok, handleApiError } from "@/lib/api-response";
import { parseUuidParam } from "@/lib/validation";
import { requireStudentContext } from "@/modules/auth";
import { getStudentOpeningById } from "@/modules/openings";

export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  try {
    const { studentProfile } = await requireStudentContext();
    const openingId = parseUuidParam(params?.id, "opening id");
    const opening = await getStudentOpeningById({
      studentId: studentProfile.id,
      openingId,
    });
    return ok({ opening });
  } catch (error) {
    return handleApiError(error);
  }
}
