import { ok, handleApiError } from "@/lib/api-response";
import { requireApiUser } from "@/modules/auth";
import { listActiveBranches } from "@/modules/students";

export async function GET() {
  try {
    await requireApiUser();
    const branches = await listActiveBranches();
    return ok({ branches });
  } catch (error) {
    return handleApiError(error);
  }
}
