import { ok, handleApiError } from "@/lib/api-response";
import { requireApiUser } from "@/modules/auth";

export async function GET() {
  try {
    const user = await requireApiUser();
    return ok({ user });
  } catch (error) {
    return handleApiError(error);
  }
}
