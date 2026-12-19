import { requireApiUser, requireStudentContext } from "@/modules/auth";
import { handleApiError } from "@/lib/api-response";
import { getObject, verifyFileLink } from "@/lib/storage";
import { receiveResume } from "@/modules/resumes";
import { prisma } from "@/lib/prisma";
import { isAdminStaff } from "@/modules/auth/permissions";
import { ForbiddenError, NotFoundError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function PUT(request) {
  try {
    const { studentProfile } = await requireStudentContext();
    const id = await verifyFileLink(request.nextUrl.searchParams.get("token"), "PUT");
    await receiveResume(request, id, studentProfile.id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function GET(request) {
  try {
    const user = await requireApiUser();
    const id = await verifyFileLink(request.nextUrl.searchParams.get("token"), "GET");
    const file = await prisma.file.findUnique({
      where: { id },
      include: {
        companyLogos: { select: { id: true }, take: 1 },
        studentResumes: { select: { student: { select: { userId: true } }, _count: { select: { applications: true } } } },
      },
    });
    if (!file) throw new NotFoundError("File not found");
    const logo = !file.studentResumes.length && file.companyLogos.length &&
      ["image/jpeg", "image/png", "image/webp"].includes(file.mimeType);
    const permitted = file.studentResumes.some(
      row => row.student.userId === user.id || (isAdminStaff(user) && row._count.applications > 0)
    );
    if (!logo && !permitted) throw new ForbiddenError();
    const bytes = await getObject(file.storageKey, file.mimeType, Number(file.sizeBytes));
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": file.mimeType,
      "Content-Disposition": logo ? "inline" : 'attachment; filename="resume.pdf"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    } });
  } catch (error) {
    return handleApiError(error);
  }
}
