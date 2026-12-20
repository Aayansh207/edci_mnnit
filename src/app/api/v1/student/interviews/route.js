import { ok, handleApiError } from "@/lib/api-response";
import { parseQuery } from "@/lib/validation";
import { requireStudentContext } from "@/modules/auth";
import {
  listStudentInterviews,
  listStudentInterviewsQuerySchema,
} from "@/modules/interviews";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { studentProfile } = await requireStudentContext({ requireProfile: false });
    const query = parseQuery(request.nextUrl.searchParams, listStudentInterviewsQuerySchema);
    if (!studentProfile) {
      return ok({ items: [], total: 0, page: query.page, pageSize: query.pageSize, profileRequired: true });
    }
    const page = await listStudentInterviews({ studentId: studentProfile.id, query });
    return ok(page);
  } catch (error) {
    return handleApiError(error);
  }
}
