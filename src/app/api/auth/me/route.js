import { ok, handleApiError } from "@/lib/api-response";
import { requireApiUser } from "@/modules/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireApiUser();
    return ok({ user });
  } catch (error) {
    return handleApiError(error);
  }
}
