import { prisma } from "@/lib/prisma";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import {
  createStudentProfileSchema,
  validateScoreAgainstScale,
} from "./students.validation";

const MANDATORY_PROFILE_FIELDS = [
  "enrollmentNumber",
  "fullName",
  "phone",
  "branchId",
  "batchYear",
  "currentSemester",
];

/**
 * Computes profile completion percentage and whether mandatory fields + at least
 * one academic record are present.
 */
export function calculateProfileCompletion(profile, academics = []) {
  if (!profile) {
    return {
      percentage: 0,
      completed: false,
      missingFields: [...MANDATORY_PROFILE_FIELDS, "academics"],
    };
  }

  const missingFields = MANDATORY_PROFILE_FIELDS.filter((field) => {
    const val = profile[field];
    return val === null || val === undefined || val === "";
  });

  const hasAcademics = Array.isArray(academics) && academics.length > 0;
  if (!hasAcademics) {
    missingFields.push("academics");
  }

  const totalChecks = MANDATORY_PROFILE_FIELDS.length + 1;
  const passedChecks = totalChecks - missingFields.length;
  const percentage = Math.round((passedChecks / totalChecks) * 100);

  return {
    percentage,
    completed: missingFields.length === 0,
    missingFields,
  };
}

/**
 * Lists active institute branches for profile/opening selection.
 */
export async function listActiveBranches() {
  return prisma.branch.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, code: true },
  });
}

/**
 * Fetches the student's profile along with branch and completion metadata.
 */
export async function getStudentProfile(userId) {
  const profile = await prisma.studentProfile.findUnique({
    where: { userId },
    include: {
      branch: { select: { id: true, name: true, code: true } },
      academics: { select: { id: true } },
    },
  });

  if (!profile) {
    return {
      profile: null,
      completion: calculateProfileCompletion(null, []),
    };
  }

  const { academics, ...profileData } = profile;
  const completion = calculateProfileCompletion(profileData, academics);

  return {
    profile: profileData,
    completion,
  };
}

/**
 * Creates or updates the authenticated student's profile.
 */
export async function upsertStudentProfile(userId, payload) {
  if (payload.branchId) {
    const branch = await prisma.branch.findFirst({
      where: { id: payload.branchId, isActive: true },
      select: { id: true },
    });
    if (!branch) {
      throw new BadRequestError("Selected branch does not exist or is inactive");
    }
  }

  const existing = await prisma.studentProfile.findUnique({
    where: { userId },
    include: { academics: { select: { id: true } } },
  });

  let updated;
  if (!existing) {
    const createPayload = createStudentProfileSchema.parse(payload);
    const completion = calculateProfileCompletion(createPayload, []);

    updated = await prisma.studentProfile.create({
      data: {
        userId,
        ...createPayload,
        profileCompleted: completion.completed,
      },
      include: {
        branch: { select: { id: true, name: true, code: true } },
      },
    });

    return { profile: updated, completion };
  }

  const merged = { ...existing, ...payload };
  const completion = calculateProfileCompletion(merged, existing.academics);

  updated = await prisma.studentProfile.update({
    where: { userId },
    data: {
      ...payload,
      profileCompleted: completion.completed,
    },
    include: {
      branch: { select: { id: true, name: true, code: true } },
    },
  });

  return { profile: updated, completion };
}

/**
 * Lists all academic records belonging to `studentId`.
 */
export async function listStudentAcademics(studentId) {
  return prisma.studentAcademic.findMany({
    where: { studentId },
    orderBy: [{ passingYear: "desc" }, { createdAt: "desc" }],
  });
}

/**
 * Adds a self-declared academic record (starts as PENDING verification).
 */
export async function createStudentAcademic(studentId, payload) {
  return prisma.$transaction(async (tx) => {
    const academic = await tx.studentAcademic.create({
      data: {
        studentId,
        ...payload,
        verificationStatus: "PENDING",
      },
    });

    const profile = await tx.studentProfile.findUnique({
      where: { id: studentId },
      include: { academics: { select: { id: true } } },
    });

    if (profile) {
      const completion = calculateProfileCompletion(profile, profile.academics);
      if (profile.profileCompleted !== completion.completed) {
        await tx.studentProfile.update({
          where: { id: studentId },
          data: { profileCompleted: completion.completed },
        });
      }
    }

    return academic;
  });
}

const SUPPORTED_ACADEMIC_FIELDS = [
  "qualification",
  "institution",
  "boardOrUniversity",
  "passingYear",
  "percentageOrCgpa",
  "gradeScale",
  "backlogs",
];

/**
 * Updates an academic record owned by `studentId`.
 * Only writes supported fields that were explicitly provided, preserves untouched
 * fields (including backlogs), validates score against scale, and resets
 * `verificationStatus` to PENDING only when a value actually changed.
 */
export async function updateStudentAcademic(studentId, academicId, payload) {
  const existing = await prisma.studentAcademic.findUnique({
    where: { id: academicId },
  });

  if (!existing) {
    throw new NotFoundError("Academic record not found");
  }

  if (existing.studentId !== studentId) {
    throw new ForbiddenError("You cannot modify another student's academic record");
  }

  const effectiveScore =
    payload.percentageOrCgpa !== undefined
      ? payload.percentageOrCgpa
      : Number(existing.percentageOrCgpa);
  const effectiveScale =
    payload.gradeScale !== undefined ? payload.gradeScale : existing.gradeScale;

  if (effectiveScale && !validateScoreAgainstScale(effectiveScore, effectiveScale)) {
    throw new ValidationError(
      `Score (${effectiveScore}) is out of range for gradeScale ${effectiveScale}`,
      [{ path: "percentageOrCgpa", message: `Must be <= 10 for ${effectiveScale}` }]
    );
  }

  const updateData = {};
  let hasMaterialChange = false;

  for (const field of SUPPORTED_ACADEMIC_FIELDS) {
    if (payload[field] !== undefined) {
      const prevVal =
        field === "percentageOrCgpa" ? Number(existing[field]) : existing[field];
      if (payload[field] !== prevVal) {
        hasMaterialChange = true;
      }
      updateData[field] = payload[field];
    }
  }

  if (!hasMaterialChange) {
    return existing;
  }

  return prisma.studentAcademic.update({
    where: { id: academicId },
    data: {
      ...updateData,
      verificationStatus: "PENDING",
    },
  });
}

/**
 * Admin: paginated list of students with search and filters (PB-06).
 */
export async function listAdminStudents({
  search,
  branchId,
  batchYear,
  profileCompleted,
  page = 1,
  pageSize = 20,
}) {
  const where = {
    ...(branchId ? { branchId } : {}),
    ...(batchYear !== undefined ? { batchYear } : {}),
    ...(profileCompleted !== undefined ? { profileCompleted } : {}),
    ...(search
      ? {
          OR: [
            { enrollmentNumber: { contains: search, mode: "insensitive" } },
            { fullName: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const skip = (page - 1) * pageSize;

  const [total, students] = await Promise.all([
    prisma.studentProfile.count({ where }),
    prisma.studentProfile.findMany({
      where,
      skip,
      take: pageSize,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: {
        id: true,
        enrollmentNumber: true,
        fullName: true,
        batchYear: true,
        currentSemester: true,
        profileCompleted: true,
        createdAt: true,
        branch: { select: { id: true, name: true, code: true } },
        user: { select: { email: true, accountStatus: true } },
      },
    }),
  ]);

  return {
    students,
    pagination: {
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize) || 1,
    },
  };
}

/**
 * Admin: detailed view of a student profile by studentProfile UUID (PB-06).
 * Excludes storage keys and unrelated internal data.
 */
export async function getAdminStudentById(studentProfileId) {
  const student = await prisma.studentProfile.findUnique({
    where: { id: studentProfileId },
    select: {
      id: true,
      enrollmentNumber: true,
      fullName: true,
      phone: true,
      branchId: true,
      batchYear: true,
      currentSemester: true,
      profileCompleted: true,
      createdAt: true,
      updatedAt: true,
      branch: { select: { id: true, name: true, code: true } },
      user: { select: { id: true, email: true, role: true, accountStatus: true } },
      academics: {
        orderBy: [{ passingYear: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          qualification: true,
          institution: true,
          boardOrUniversity: true,
          passingYear: true,
          percentageOrCgpa: true,
          gradeScale: true,
          backlogs: true,
          verificationStatus: true,
          updatedAt: true,
        },
      },
      resumes: {
        where: { status: "READY" },
        orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          title: true,
          isDefault: true,
          createdAt: true,
          file: {
            select: { id: true, originalName: true, mimeType: true, sizeBytes: true },
          },
        },
      },
    },
  });

  if (!student) {
    throw new NotFoundError("Student profile not found");
  }

  return {
    ...student,
    resumes: student.resumes.map((r) => ({
      ...r,
      file: r.file ? { ...r.file, sizeBytes: Number(r.file.sizeBytes) } : null,
    })),
  };
}

/**
 * Admin: approved profile corrections with mandatory reason and AuditLog entry
 * written atomically in the same transaction (PB-06).
 */
export async function updateAdminStudentProfile({
  actorId,
  studentProfileId,
  payload,
}) {
  const { reason, ...fields } = payload;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.studentProfile.findUnique({
      where: { id: studentProfileId },
      include: { academics: { select: { id: true } } },
    });

    if (!existing) {
      throw new NotFoundError("Student profile not found");
    }

    if (fields.branchId) {
      const branch = await tx.branch.findFirst({
        where: { id: fields.branchId, isActive: true },
        select: { id: true },
      });
      if (!branch) {
        throw new BadRequestError("Selected branch does not exist or is inactive");
      }
    }

    const merged = { ...existing, ...fields };
    const completion = calculateProfileCompletion(merged, existing.academics);

    const oldValues = {};
    const newValues = {};
    for (const key of [
      "enrollmentNumber",
      "fullName",
      "phone",
      "branchId",
      "batchYear",
      "currentSemester",
    ]) {
      if (fields[key] !== undefined && fields[key] !== existing[key]) {
        oldValues[key] = existing[key];
        newValues[key] = fields[key];
      }
    }

    const updated = await tx.studentProfile.update({
      where: { id: studentProfileId },
      data: {
        ...fields,
        profileCompleted: completion.completed,
      },
      include: {
        branch: { select: { id: true, name: true, code: true } },
      },
    });

    await tx.auditLog.create({
      data: {
        actorId,
        action: "ADMIN_UPDATE_STUDENT_PROFILE",
        entityType: "STUDENT_PROFILE",
        entityId: studentProfileId,
        oldValues,
        newValues,
        metadata: { reason },
      },
    });

    return { student: updated, completion };
  });
}
