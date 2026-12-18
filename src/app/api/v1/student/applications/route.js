import { ok, handleApiError } from "@/lib/api-response";
import { parseQuery } from "@/lib/validation";
import { requireStudentContext } from "@/modules/auth";
import {
  listStudentApplications,
  listStudentApplicationsQuerySchema,
} from "@/modules/applications";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { studentProfile } = await requireStudentContext();
    const query = parseQuery(request.nextUrl.searchParams, listStudentApplicationsQuerySchema);
    const page = await listStudentApplications({ studentId: studentProfile.id, query });
    return ok(page);
  } catch (error) {
    return handleApiError(error);
  }
}
