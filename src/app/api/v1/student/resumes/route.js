import { ok, created, handleApiError } from "@/lib/api-response";
import { parseBody } from "@/lib/validation";
import { requireStudentContext } from "@/modules/auth";
import {
  listStudentResumes,
  createStudentResume,
  createResumeSchema,
} from "@/modules/resumes";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { studentProfile } = await requireStudentContext({ requireProfile: false });
    if (!studentProfile) return ok({ resumes: [], profileRequired: true });
    const resumes = await listStudentResumes(studentProfile.id);
    return ok({ resumes });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const { studentProfile } = await requireStudentContext();
    const payload = await parseBody(request, createResumeSchema);
    const result = await createStudentResume({
      studentId: studentProfile.id,
      payload,
    });
    return created(result);
  } catch (error) {
    return handleApiError(error);
  }
}
