import { ok, handleApiError } from "@/lib/api-response";
import { parseUuidParam } from "@/lib/validation";
import { requireStudentContext } from "@/modules/auth";
import { checkStudentOpeningEligibility } from "@/modules/eligibility";

export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  try {
    const { studentProfile } = await requireStudentContext();
    const openingId = parseUuidParam(params?.id, "opening id");
    const result = await checkStudentOpeningEligibility(studentProfile.id, openingId);
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
