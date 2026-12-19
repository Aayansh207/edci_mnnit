import { prisma } from "@/lib/prisma";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/lib/errors";
import {
  buildResumeStorageKey,
  createSignedDownloadUrl,
  createSignedUploadUrl,
  deleteStoredObject,
  verifyStoredObject,
} from "@/lib/storage";

function toResumeDto(resume, signedDownload = null) {
  return {
    id: resume.id,
    title: resume.title,
    status: resume.status,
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
    ...(signedDownload
      ? { downloadUrl: signedDownload.url, downloadUrlExpiresAt: signedDownload.expiresAt }
      : {}),
  };
}

/**
 * Lists only READY resume versions for `studentId` with short-lived signed URLs.
 * Pending uploads are excluded until completed (PB-04).
 */
export async function listStudentResumes(studentId) {
  const resumes = await prisma.studentResume.findMany({
    where: { studentId, status: "READY" },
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
 * Initiates a resume upload: validates storage readiness and generates a signed
 * upload URL BEFORE inserting a PENDING resume row (never alters defaults yet).
 */
export async function createStudentResume({ userId, studentId, payload }) {
  const storageKey = buildResumeStorageKey(studentId, payload.originalName);
  const upload = await createSignedUploadUrl(storageKey, {
    mimeType: payload.mimeType,
  });

  const createdResume = await prisma.$transaction(async (tx) => {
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
        status: "PENDING",
        isDefault: false,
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

  return {
    resume: toResumeDto(createdResume),
    upload,
    requestedDefault: Boolean(payload.isDefault),
  };
}

/**
 * Finalizes a PENDING resume upload after verifying the stored object.
 * Idempotent when already READY; atomically promotes default if requested or
 * if no other READY default exists.
 */
export async function completeStudentResume({ studentId, resumeId, isDefault }) {
  const existing = await prisma.studentResume.findUnique({
    where: { id: resumeId },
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
  });

  if (!existing) {
    throw new NotFoundError("Resume not found");
  }

  if (existing.studentId !== studentId) {
    throw new ForbiddenError("You cannot complete another student's resume upload");
  }

  if (existing.status === "READY") {
    const signed = existing.file?.storageKey
      ? await createSignedDownloadUrl(existing.file.storageKey)
      : null;
    return { resume: toResumeDto(existing, signed), alreadyReady: true };
  }

  const verification = await verifyStoredObject(existing.file.storageKey, {
    expectedSizeBytes: Number(existing.file.sizeBytes),
    expectedMimeType: existing.file.mimeType,
  });

  if (!verification.exists || !verification.verified) {
    throw new BadRequestError(
      verification.reason || "Uploaded PDF could not be verified in private storage"
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const hasReadyDefault = await tx.studentResume.findFirst({
      where: { studentId, status: "READY", isDefault: true },
      select: { id: true },
    });

    const shouldBeDefault = Boolean(isDefault) || !hasReadyDefault;

    if (shouldBeDefault) {
      await tx.studentResume.updateMany({
        where: { studentId, isDefault: true },
        data: { isDefault: false },
      });
    }

    return tx.studentResume.update({
      where: { id: resumeId },
      data: {
        status: "READY",
        isDefault: shouldBeDefault,
      },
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
    });
  });

  const signed = updated.file?.storageKey
    ? await createSignedDownloadUrl(updated.file.storageKey)
    : null;

  return { resume: toResumeDto(updated, signed), alreadyReady: false };
}

/**
 * Sets an existing READY resume as the student's default resume.
 */
export async function setDefaultStudentResume(studentId, resumeId) {
  const existing = await prisma.studentResume.findUnique({
    where: { id: resumeId },
  });

  if (!existing) {
    throw new NotFoundError("Resume not found");
  }

  if (existing.studentId !== studentId) {
    throw new ForbiddenError("You cannot modify another student's resume");
  }

  if (existing.status !== "READY") {
    throw new BadRequestError("Only completed READY resumes can be set as default");
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.studentResume.updateMany({
      where: { studentId, isDefault: true },
      data: { isDefault: false },
    });

    return tx.studentResume.update({
      where: { id: resumeId },
      data: { isDefault: true },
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

  return { resume: toResumeDto(updated) };
}

/**
 * Deletes a student's resume only if they own it and it is not attached to any
 * submitted application (SRS FR-12). Promotes the newest remaining READY version
 * if the deleted resume was the default.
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
        where: { studentId, status: "READY" },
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
 * Verifies that `resumeId` exists, belongs to `studentId`, and is READY.
 * Accepts an optional Prisma transaction client `db` for atomic application submission.
 */
export async function verifyResumeOwnership(studentId, resumeId, db = prisma) {
  const resume = await db.studentResume.findUnique({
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

  if (resume.status !== "READY") {
    throw new BadRequestError("Selected resume upload has not been completed");
  }

  return resume;
}
