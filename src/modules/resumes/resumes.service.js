import { randomUUID } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import { createResumeSchema } from "./resumes.validation";
import { prisma } from "@/lib/prisma";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  getObject,
  putObject,
  createSignedDownloadUrl,
  createSignedUploadUrl,
  deleteStoredObject,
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
    ...(signedDownload ? { downloadUrl: signedDownload.url, downloadUrlExpiresAt: signedDownload.expiresAt } : {}),
  };
}

/**
 * Lists all resume versions for `studentId` with short-lived signed download URLs.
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
        ? await createSignedDownloadUrl(resume.file.id)
        : null;
      return toResumeDto(resume, signed);
    })
  );
}

// The reservation is invisible to listing, default selection and application APIs.
export async function createStudentResume({ studentId, payload }) {
  const id = randomUUID();
  const upload = await createSignedUploadUrl(id);
  await prisma.storageTask.create({ data: {
    id, studentId, metadata: payload, storageKey: "resumes/" + studentId + "/" + id + ".pdf",
    dueAt: new Date(upload.expiresAt * 1000),
  } });
  return { resume: { id, title: payload.title, status: "PENDING" }, upload };
}

async function reservation(id, studentId) {
  const task = await prisma.storageTask.findUnique({ where: { id } });
  if (!task || !task.studentId || task.dueAt <= new Date()) throw new NotFoundError("Upload missing or expired");
  if (task.studentId !== studentId) throw new ForbiddenError();
  return { ...task, metadata: createResumeSchema.parse(task.metadata) };
}

async function validatePdf(bytes) {
  try {
    if (bytes.toString("ascii", 0, 5) !== "%PDF-" || !bytes.subarray(-1024).includes("%%EOF")) throw Error();
    const pdf = await PDFDocument.load(bytes, { throwOnInvalidObject: true, updateMetadata: false });
    if (!pdf.getPageCount()) throw Error();
  } catch {
    throw new ValidationError("Upload a readable, unencrypted PDF with at least one page");
  }
}

export async function receiveResume(request, id, studentId) {
  const { storageKey, metadata } = await reservation(id, studentId);
  if (request.headers.get("content-type") !== metadata.mimeType || !request.body) {
    throw new ValidationError("Expected application/pdf");
  }
  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > metadata.sizeBytes) {
      await reader.cancel();
      throw new ValidationError("Uploaded PDF exceeds declared length");
    }
    chunks.push(value);
  }
  if (length !== metadata.sizeBytes) throw new ValidationError("Incomplete PDF");
  const bytes = Buffer.concat(chunks);
  await validatePdf(bytes);
  // A slow upload may have outlived the reservation.
  await reservation(id, studentId);
  await putObject(storageKey, bytes);
}

export async function completeResume(id, studentProfile, requestedDefault = undefined) {
  const { id: studentId, userId } = studentProfile;
  const existing = await prisma.studentResume.findFirst({ where: { id, studentId, status: "READY" }, include: { file: true } });
  if (existing) return toResumeDto(existing);
  const { storageKey, metadata } = await reservation(id, studentId);
  const { originalName, mimeType, sizeBytes, title } = metadata;
  await validatePdf(await getObject(storageKey, mimeType, sizeBytes));
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM student_profiles WHERE id = ${studentId}::uuid FOR UPDATE`;
    const claimed = await tx.storageTask.deleteMany({ where: { id, studentId, dueAt: { gt: new Date() } } });
    if (!claimed.count) {
      const completed = await tx.studentResume.findFirst({ where: { id, studentId, status: "READY" }, include: { file: true } });
      if (completed) return toResumeDto(completed);
      throw new ConflictError("Upload expired");
    }
    const isDefault = (requestedDefault ?? metadata.isDefault) || !(await tx.studentResume.count({ where: { studentId, status: "READY" } }));
    if (isDefault) await tx.studentResume.updateMany({
      where: { studentId, isDefault: true }, data: { isDefault: false },
    });
    const file = await tx.file.create({
      data: { storageKey, originalName, mimeType, sizeBytes: BigInt(sizeBytes), uploadedBy: userId },
    });
    return toResumeDto(await tx.studentResume.create({
      data: { id, studentId, fileId: file.id, title, isDefault, status: "READY" }, include: { file: true },
    }));
  });
}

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
    await tx.$queryRaw`SELECT id FROM student_profiles WHERE id = ${studentId}::uuid FOR UPDATE`;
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

  const task = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM student_profiles WHERE id = ${studentId}::uuid FOR UPDATE`;
    const current = await tx.studentResume.findUniqueOrThrow({ where: { id: resumeId } });
    await tx.studentResume.delete({ where: { id: resumeId } });

    if (existing.file?.id) {
      await tx.file.delete({ where: { id: existing.file.id } });
    }

    if (current.isDefault) {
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
    return tx.storageTask.create({ data: { storageKey: existing.file.storageKey, dueAt: new Date() } });
  });

  try {
    await deleteStoredObject(task.storageKey);
    await prisma.storageTask.deleteMany({ where: { id: task.id } });
    return { deleted: true, id: resumeId, cleanupPending: false };
  } catch {
    console.warn("[STORAGE_CLEANUP_PENDING]");
    return { deleted: true, id: resumeId, cleanupPending: true };
  }
}

/**
 * Verifies that `resumeId` exists and belongs to `studentId`.
 * Exported for application submission transactions.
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
