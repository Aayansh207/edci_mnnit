import { ok, created, handleApiError } from "@/lib/api-response";
import { parseBody } from "@/lib/validation";
import { requireStudentContext } from "@/modules/auth";
import {
  listStudentAcademics,
  createStudentAcademic,
  createAcademicSchema,
} from "@/modules/students";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { studentProfile } = await requireStudentContext({ requireProfile: false });
    if (!studentProfile) return ok({ academics: [], profileRequired: true });
    const academics = await listStudentAcademics(studentProfile.id);
    return ok({ academics });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const { studentProfile } = await requireStudentContext();
    const payload = await parseBody(request, createAcademicSchema);
    const academic = await createStudentAcademic(studentProfile.id, payload);
    return created({ academic });
  } catch (error) {
    return handleApiError(error);
  }
}
