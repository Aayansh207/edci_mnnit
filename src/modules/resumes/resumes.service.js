import { prisma } from "@/lib/prisma";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import {
  buildResumeStorageKey,
  createSignedDownloadUrl,
  createSignedUploadUrl,
  deleteStoredObject,
} from "@/lib/storage";

function toResumeDto(resume, signedDownload = null) {
  return {
    id: resume.id,
    title: resume.title,
    isDefault: resume.isDefault,
    createdAt: resume.createdAt,
    file: resume.file
      ? {
          id: resume.file.id,
          originalName: resume.file.originalName,
          mimeType: resume.file.mimeType,
          sizeBytes: Number(resume.file.sizeBytes),
          createdAt: resume.file.createdAt,
        }
      : null,
    ...(signedDownload ? { downloadUrl: signedDownload.url, downloadUrlExpiresAt: signedDownload.expiresAt } : {}),
  };
}

/**
 * Lists all resume versions for `studentId` with short-lived signed download URLs.
 */
export async function listStudentResumes(studentId) {
  const resumes = await prisma.studentResume.findMany({
    where: { studentId },
    include: {
      file: {
        select: {
          id: true,
          storageKey: true,
          originalName: true,
          mimeType: true,
          sizeBytes: true,
          createdAt: true,
        },
      },
    },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });

  return Promise.all(
    resumes.map(async (resume) => {
      const signed = resume.file?.storageKey
        ? await createSignedDownloadUrl(resume.file.storageKey)
        : null;
      return toResumeDto(resume, signed);
    })
  );
}

/**
 * Creates file + resume metadata for the authenticated student and returns
 * a short-lived signed upload URL for private object storage.
 */
export async function createStudentResume({ userId, studentId, payload }) {
  const storageKey = buildResumeStorageKey(studentId, payload.originalName);

  const createdResume = await prisma.$transaction(async (tx) => {
    const existingCount = await tx.studentResume.count({
      where: { studentId },
    });

    const shouldBeDefault = payload.isDefault || existingCount === 0;

    if (shouldBeDefault && existingCount > 0) {
      await tx.studentResume.updateMany({
        where: { studentId, isDefault: true },
        data: { isDefault: false },
      });
    }

    const file = await tx.file.create({
      data: {
        storageKey,
        originalName: payload.originalName,
        mimeType: payload.mimeType,
        sizeBytes: BigInt(payload.sizeBytes),
        uploadedBy: userId,
      },
    });

    return tx.studentResume.create({
      data: {
        studentId,
        fileId: file.id,
        title: payload.title,
        isDefault: shouldBeDefault,
      },
      include: {
        file: {
          select: {
            id: true,
            originalName: true,
            mimeType: true,
            sizeBytes: true,
            createdAt: true,
          },
        },
      },
    });
  });

  const upload = await createSignedUploadUrl(storageKey, {
    mimeType: payload.mimeType,
  });

  return {
    resume: toResumeDto(createdResume),
    upload,
  };
}

/**
 * Deletes a student's resume only if they own it and it is not attached to any
 * submitted application (SRS FR-12).
 */
export async function deleteStudentResume(studentId, resumeId) {
  const existing = await prisma.studentResume.findUnique({
    where: { id: resumeId },
    include: {
      file: { select: { id: true, storageKey: true } },
      _count: { select: { applications: true } },
    },
  });

  if (!existing) {
    throw new NotFoundError("Resume not found");
  }

  if (existing.studentId !== studentId) {
    throw new ForbiddenError("You cannot delete another student's resume");
  }

  if (existing._count.applications > 0) {
    throw new ConflictError(
      "This resume is attached to one or more submitted applications and cannot be deleted"
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.studentResume.delete({ where: { id: resumeId } });

    if (existing.file?.id) {
      await tx.file.delete({ where: { id: existing.file.id } });
    }

    if (existing.isDefault) {
      const nextResume = await tx.studentResume.findFirst({
        where: { studentId },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      });

      if (nextResume) {
        await tx.studentResume.update({
          where: { id: nextResume.id },
          data: { isDefault: true },
        });
      }
    }
  });

  if (existing.file?.storageKey) {
    await deleteStoredObject(existing.file.storageKey).catch((err) => {
      console.warn("[STORAGE_DELETE_WARN]", err);
    });
  }

  return { deleted: true, id: resumeId };
}

/**
 * Verifies that `resumeId` exists and belongs to `studentId`.
 * Exported for application submission transactions.
 */
export async function verifyResumeOwnership(studentId, resumeId) {
  const resume = await prisma.studentResume.findUnique({
    where: { id: resumeId },
    include: {
      file: {
        select: { id: true, originalName: true, mimeType: true, sizeBytes: true },
      },
    },
  });

  if (!resume) {
    throw new NotFoundError("Selected resume was not found");
  }

  if (resume.studentId !== studentId) {
    throw new ForbiddenError("Selected resume does not belong to the authenticated student");
  }

  return resume;
}
