import { prisma } from "@/lib/prisma";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import { buildPage } from "@/lib/pagination";
import { recordAuditLog } from "@/modules/audit";
import { sendBulkNotifications } from "@/modules/notifications";
import { toPublicCompanyDto } from "@/modules/companies";
import { evaluateEligibility, getAcceptingOpeningsWhere } from "@/modules/eligibility";
import {
  canTransitionOpeningStatus,
  getAllowedOpeningActions,
  OPENING_STATUSES,
} from "./openings.constants";

function formatBranches(eligibleBranches = []) {
  return eligibleBranches.map((entry) => ({
    id: entry.branch.id,
    name: entry.branch.name,
    code: entry.branch.code,
  }));
}

function buildCriteriaSnapshot(opening) {
  const eligibleBatchYears = [...new Set(opening.eligibleBatchYears ?? [])].sort((a, b) => a - b);
  const eligibleBranchIds = [
    ...new Set((opening.eligibleBranches || []).map((item) => item.branchId)),
  ].sort();

  return {
    minCgpa: opening.minCgpa != null ? Number(opening.minCgpa) : null,
    maxBacklogs: opening.maxBacklogs ?? null,
    eligibleBatchYears,
    minSemester: opening.minSemester ?? null,
    maxSemester: opening.maxSemester ?? null,
    eligibleBranchIds,
  };
}

function criteriaChanged(before, after) {
  return JSON.stringify(before) !== JSON.stringify(after);
}

/**
 * Projects an opening record for admin/HR consumption.
 */
export function toAdminOpeningDto(opening) {
  return {
    id: opening.id,
    companyId: opening.companyId,
    company: opening.company
      ? {
          id: opening.company.id,
          name: opening.company.name,
          status: opening.company.status,
          industry: opening.company.industry,
          location: opening.company.location,
        }
      : null,
    title: opening.title,
    description: opening.description,
    responsibilities: opening.responsibilities,
    qualifications: opening.qualifications,
    employmentType: opening.employmentType,
    workMode: opening.workMode,
    location: opening.location,
    compensation: opening.compensation,
    minCgpa: opening.minCgpa != null ? Number(opening.minCgpa) : null,
    maxBacklogs: opening.maxBacklogs,
    eligibleBatchYears: opening.eligibleBatchYears ?? [],
    eligibleBranches: formatBranches(opening.eligibleBranches),
    minSemester: opening.minSemester,
    maxSemester: opening.maxSemester,
    deadline: opening.deadline,
    vacancies: opening.vacancies,
    additionalInstructions: opening.additionalInstructions,
    status: opening.status,
    publishedAt: opening.publishedAt,
    createdBy: opening.createdBy,
    updatedBy: opening.updatedBy,
    createdAt: opening.createdAt,
    updatedAt: opening.updatedAt,
    allowedActions: getAllowedOpeningActions(opening.status),
    ...(opening._count ? { applicationsCount: opening._count.applications ?? 0 } : {}),
  };
}

/**
 * Projects an opening record for student opportunity discovery.
 * Uses `toPublicCompanyDto` so confidential company details are never leaked.
 */
export async function toStudentOpeningDto(opening, { eligibility = null, application = null } = {}) {
  const company = await toPublicCompanyDto(opening.company);
  return {
    id: opening.id,
    companyId: opening.companyId,
    company,
    title: opening.title,
    description: opening.description,
    responsibilities: opening.responsibilities,
    qualifications: opening.qualifications,
    employmentType: opening.employmentType,
    workMode: opening.workMode,
    location: opening.location,
    compensation: opening.compensation,
    minCgpa: opening.minCgpa != null ? Number(opening.minCgpa) : null,
    maxBacklogs: opening.maxBacklogs,
    eligibleBatchYears: opening.eligibleBatchYears ?? [],
    eligibleBranches: formatBranches(opening.eligibleBranches),
    minSemester: opening.minSemester,
    maxSemester: opening.maxSemester,
    deadline: opening.deadline,
    vacancies: opening.vacancies,
    additionalInstructions: opening.additionalInstructions,
    status: opening.status,
    publishedAt: opening.publishedAt,
    ...(eligibility ? { eligibility } : {}),
    application: application
      ? {
          id: application.id,
          status: application.status,
          submittedAt: application.submittedAt,
        }
      : null,
  };
}

const ADMIN_OPENING_INCLUDE = {
  company: {
    select: {
      id: true,
      name: true,
      status: true,
      industry: true,
      location: true,
    },
  },
  eligibleBranches: {
    include: {
      branch: { select: { id: true, name: true, code: true } },
    },
  },
  _count: { select: { applications: true } },
};

async function validateBranchIds(branchIds = [], db = prisma) {
  const uniqueIds = [...new Set(branchIds)].sort();
  if (uniqueIds.length === 0) return [];

  const found = await db.branch.findMany({
    where: { id: { in: uniqueIds }, isActive: true },
    select: { id: true },
  });

  if (found.length !== uniqueIds.length) {
    throw new BadRequestError("One or more selected branches do not exist or are inactive");
  }

  return uniqueIds;
}

/**
 * Lists openings for staff with server-side pagination and filters.
 */
export async function listAdminOpenings(query) {
  const { page = 1, pageSize = 10, search, companyId, status, employmentType, workMode } = query;

  const where = {
    ...(companyId ? { companyId } : {}),
    ...(status ? { status } : {}),
    ...(employmentType ? { employmentType } : {}),
    ...(workMode ? { workMode } : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: "insensitive" } },
            { location: { contains: search, mode: "insensitive" } },
            { company: { name: { contains: search, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [total, openings] = await Promise.all([
    prisma.opening.count({ where }),
    prisma.opening.findMany({
      where,
      include: ADMIN_OPENING_INCLUDE,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return buildPage({
    items: openings.map(toAdminOpeningDto),
    total,
    page,
    pageSize,
  });
}

/**
 * Retrieves full admin details for a single opening.
 */
export async function getAdminOpeningById(openingId) {
  const opening = await prisma.opening.findUnique({
    where: { id: openingId },
    include: ADMIN_OPENING_INCLUDE,
  });

  if (!opening) {
    throw new NotFoundError("Opening not found");
  }

  return toAdminOpeningDto(opening);
}

/**
 * Creates a recruitment opening in DRAFT status for an existing company.
 */
export async function createOpening({ userId, payload }) {
  const company = await prisma.company.findUnique({
    where: { id: payload.companyId },
    select: { id: true, name: true, status: true },
  });

  if (!company) {
    throw new NotFoundError("Referenced company was not found");
  }

  if (payload.deadline <= new Date()) {
    throw new ValidationError("Application deadline must be in the future", [
      { path: "deadline", message: "Application deadline must be in the future" },
    ]);
  }

  const branchIds = await validateBranchIds(payload.eligibleBranchIds);
  const batchYears = [...new Set(payload.eligibleBatchYears || [])].sort((a, b) => a - b);

  const createdOpening = await prisma.$transaction(async (tx) => {
    const opening = await tx.opening.create({
      data: {
        companyId: payload.companyId,
        title: payload.title,
        description: payload.description,
        responsibilities: payload.responsibilities ?? null,
        qualifications: payload.qualifications ?? null,
        employmentType: payload.employmentType,
        workMode: payload.workMode,
        location: payload.location ?? null,
        compensation: payload.compensation ?? null,
        minCgpa: payload.minCgpa ?? null,
        maxBacklogs: payload.maxBacklogs ?? null,
        eligibleBatchYears: batchYears,
        minSemester: payload.minSemester ?? null,
        maxSemester: payload.maxSemester ?? null,
        deadline: payload.deadline,
        vacancies: payload.vacancies ?? null,
        additionalInstructions: payload.additionalInstructions ?? null,
        status: OPENING_STATUSES.DRAFT,
        createdBy: userId,
        updatedBy: userId,
        ...(branchIds.length > 0
          ? {
              eligibleBranches: {
                createMany: {
                  data: branchIds.map((branchId) => ({ branchId })),
                },
              },
            }
          : {}),
      },
      include: ADMIN_OPENING_INCLUDE,
    });

    await recordAuditLog({
      tx,
      actorId: userId,
      action: "OPENING_CREATED",
      entityType: "Opening",
      entityId: opening.id,
      newValues: {
        title: opening.title,
        companyId: opening.companyId,
        status: opening.status,
        deadline: opening.deadline,
        criteria: buildCriteriaSnapshot(opening),
      },
    });

    return opening;
  });

  return toAdminOpeningDto(createdOpening);
}

/**
 * Updates an opening atomically while preserving omitted fields and eligibility
 * relations, blocking edits to CLOSED or ARCHIVED openings, and auditing
 * material eligibility criteria changes on PUBLISHED openings.
 */
export async function updateOpening({ openingId, userId, payload }) {
  const updatedOpening = await prisma.$transaction(async (tx) => {
    // Follow global lock order: companies (FOR SHARE) -> openings (FOR UPDATE)
    if (payload.companyId) {
      await tx.$queryRaw`SELECT id FROM companies WHERE id = ${payload.companyId}::uuid FOR SHARE`;
    }

    await tx.$queryRaw`SELECT id FROM openings WHERE id = ${openingId}::uuid FOR UPDATE`;

    const existing = await tx.opening.findUnique({
      where: { id: openingId },
      include: {
        company: { select: { id: true, status: true } },
        eligibleBranches: { select: { branchId: true } },
      },
    });

    if (!existing) {
      throw new NotFoundError("Opening not found");
    }

    if (
      existing.status === OPENING_STATUSES.CLOSED ||
      existing.status === OPENING_STATUSES.ARCHIVED
    ) {
      throw new ConflictError(`Cannot modify an opening in ${existing.status} status`);
    }

    if (payload.companyId && payload.companyId !== existing.companyId) {
      const company = await tx.company.findUnique({
        where: { id: payload.companyId },
        select: { id: true, status: true },
      });
      if (!company) {
        throw new NotFoundError("Referenced company was not found");
      }
      if (existing.status === OPENING_STATUSES.PUBLISHED && company.status !== "ACTIVE") {
        throw new ConflictError("Published openings cannot be assigned to an inactive company");
      }
    }

    const nextMinSem = payload.minSemester !== undefined ? payload.minSemester : existing.minSemester;
    const nextMaxSem = payload.maxSemester !== undefined ? payload.maxSemester : existing.maxSemester;
    if (nextMinSem != null && nextMaxSem != null && nextMinSem > nextMaxSem) {
      throw new ValidationError(
        "Maximum semester must be greater than or equal to minimum semester",
        [{ path: "maxSemester", message: "Maximum semester must be >= minimum semester" }]
      );
    }

    const branchIds =
      payload.eligibleBranchIds !== undefined
        ? await validateBranchIds(payload.eligibleBranchIds, tx)
        : null;

    const batchYears =
      payload.eligibleBatchYears !== undefined
        ? [...new Set(payload.eligibleBatchYears)].sort((a, b) => a - b)
        : undefined;

    const oldCriteria = buildCriteriaSnapshot(existing);

    if (branchIds !== null) {
      const existingBranchIds = [...new Set(existing.eligibleBranches.map((b) => b.branchId))].sort();
      const branchesDiffer =
        existingBranchIds.length !== branchIds.length ||
        existingBranchIds.some((branchId, idx) => branchId !== branchIds[idx]);

      if (branchesDiffer) {
        await tx.openingEligibleBranch.deleteMany({ where: { openingId } });
        if (branchIds.length > 0) {
          await tx.openingEligibleBranch.createMany({
            data: branchIds.map((branchId) => ({ openingId, branchId })),
          });
        }
      }
    }

    const opening = await tx.opening.update({
      where: { id: openingId },
      data: {
        ...(payload.companyId !== undefined ? { companyId: payload.companyId } : {}),
        ...(payload.title !== undefined ? { title: payload.title } : {}),
        ...(payload.description !== undefined ? { description: payload.description } : {}),
        ...(payload.responsibilities !== undefined
          ? { responsibilities: payload.responsibilities }
          : {}),
        ...(payload.qualifications !== undefined ? { qualifications: payload.qualifications } : {}),
        ...(payload.employmentType !== undefined ? { employmentType: payload.employmentType } : {}),
        ...(payload.workMode !== undefined ? { workMode: payload.workMode } : {}),
        ...(payload.location !== undefined ? { location: payload.location } : {}),
        ...(payload.compensation !== undefined ? { compensation: payload.compensation } : {}),
        ...(payload.minCgpa !== undefined ? { minCgpa: payload.minCgpa } : {}),
        ...(payload.maxBacklogs !== undefined ? { maxBacklogs: payload.maxBacklogs } : {}),
        ...(batchYears !== undefined ? { eligibleBatchYears: batchYears } : {}),
        ...(payload.minSemester !== undefined ? { minSemester: payload.minSemester } : {}),
        ...(payload.maxSemester !== undefined ? { maxSemester: payload.maxSemester } : {}),
        ...(payload.deadline !== undefined ? { deadline: payload.deadline } : {}),
        ...(payload.vacancies !== undefined ? { vacancies: payload.vacancies } : {}),
        ...(payload.additionalInstructions !== undefined
          ? { additionalInstructions: payload.additionalInstructions }
          : {}),
        updatedBy: userId,
      },
      include: ADMIN_OPENING_INCLUDE,
    });

    const newCriteria = buildCriteriaSnapshot(opening);

    await recordAuditLog({
      tx,
      actorId: userId,
      action: "OPENING_UPDATED",
      entityType: "Opening",
      entityId: opening.id,
      oldValues: {
        title: existing.title,
        deadline: existing.deadline,
        criteria: oldCriteria,
      },
      newValues: {
        title: opening.title,
        deadline: opening.deadline,
        criteria: newCriteria,
      },
    });

    if (existing.status === OPENING_STATUSES.PUBLISHED && criteriaChanged(oldCriteria, newCriteria)) {
      await recordAuditLog({
        tx,
        actorId: userId,
        action: "OPENING_ELIGIBILITY_MODIFIED",
        entityType: "Opening",
        entityId: opening.id,
        oldValues: oldCriteria,
        newValues: newCriteria,
        metadata: { statusAtUpdate: existing.status },
      });
    }

    return opening;
  });

  return toAdminOpeningDto(updatedOpening);
}

/**
 * Transitions an opening status through validated lifecycle rules.
 */
export async function transitionOpeningStatus({ openingId, userId, targetStatus }) {
  const preRead = await prisma.opening.findUnique({
    where: { id: openingId },
    select: { id: true, companyId: true },
  });

  if (!preRead) {
    throw new NotFoundError("Opening not found");
  }

  const { updated, previousStatus, branchIds, eligibleBatchYears } = await prisma.$transaction(
    async (tx) => {
      // Global lock order: companies (FOR SHARE) -> openings (FOR UPDATE)
      await tx.$queryRaw`SELECT id FROM companies WHERE id = ${preRead.companyId}::uuid FOR SHARE`;
      await tx.$queryRaw`SELECT id FROM openings WHERE id = ${openingId}::uuid FOR UPDATE`;

      const existing = await tx.opening.findUnique({
        where: { id: openingId },
        include: {
          company: { select: { id: true, name: true, status: true } },
          eligibleBranches: { select: { branchId: true } },
        },
      });

      if (!existing) {
        throw new NotFoundError("Opening not found");
      }

      if (existing.companyId !== preRead.companyId) {
        throw new ConflictError("Opening was modified concurrently; please retry");
      }

      if (!canTransitionOpeningStatus(existing.status, targetStatus)) {
        throw new ConflictError(
          `Invalid opening status transition from ${existing.status} to ${targetStatus}`
        );
      }

      if (targetStatus === OPENING_STATUSES.PUBLISHED) {
        if (existing.company?.status !== "ACTIVE") {
          throw new ConflictError("Cannot publish an opening for an inactive company");
        }
        if (existing.deadline <= new Date()) {
          throw new ValidationError("Cannot publish an opening whose deadline has already passed", [
            { path: "deadline", message: "Update the deadline to a future date before publishing" },
          ]);
        }
      }

      const opening = await tx.opening.update({
        where: { id: openingId },
        data: {
          status: targetStatus,
          ...(targetStatus === OPENING_STATUSES.PUBLISHED && !existing.publishedAt
            ? { publishedAt: new Date() }
            : {}),
          updatedBy: userId,
        },
        include: ADMIN_OPENING_INCLUDE,
      });

      await recordAuditLog({
        tx,
        actorId: userId,
        action: `OPENING_${targetStatus}`,
        entityType: "Opening",
        entityId: opening.id,
        oldValues: { status: existing.status },
        newValues: { status: opening.status },
      });

      return {
        updated: opening,
        previousStatus: existing.status,
        branchIds: existing.eligibleBranches.map((item) => item.branchId),
        eligibleBatchYears: existing.eligibleBatchYears,
      };
    }
  );

  // Notify targeted active students on initial publish (stable keyset pagination,
  // per-batch idempotency against existing notifications, bounded concurrency, non-blocking).
  if (targetStatus === OPENING_STATUSES.PUBLISHED && previousStatus === OPENING_STATUSES.DRAFT) {
    try {
      const baseWhere = {
        user: { accountStatus: "ACTIVE" },
        ...(branchIds.length > 0 ? { branchId: { in: branchIds } } : {}),
        ...(eligibleBatchYears.length > 0 ? { batchYear: { in: eligibleBatchYears } } : {}),
      };

      const batchSize = 100;
      let lastId = null;

      while (true) {
        const rows = await prisma.studentProfile.findMany({
          where: {
            ...baseWhere,
            ...(lastId ? { id: { gt: lastId } } : {}),
          },
          orderBy: { id: "asc" },
          take: batchSize,
          select: { id: true, userId: true },
        });

        if (rows.length === 0) break;
        lastId = rows[rows.length - 1].id;

        const existing = await prisma.notification.findMany({
          where: {
            userId: { in: rows.map((student) => student.userId) },
            type: "OPENING_PUBLISHED",
            entityType: "Opening",
            entityId: updated.id,
          },
          select: { userId: true },
        });
        const notifiedUserIds = new Set(existing.map((item) => item.userId));
        const pending = rows.filter((student) => !notifiedUserIds.has(student.userId));

        if (pending.length > 0) {
          await sendBulkNotifications(
            pending.map((student) => ({
              userId: student.userId,
              title: `New Opening: ${updated.title}`,
              message: `${updated.company?.name || "A partner company"} is now accepting applications for ${updated.title}.`,
              type: "OPENING_PUBLISHED",
              entityType: "Opening",
              entityId: updated.id,
            })),
            { batchSize, concurrency: 10 }
          );
        }

        if (rows.length < batchSize) break;
      }
    } catch (notifyError) {
      console.warn("[OPENING_PUBLISH_NOTIFY_WARN]", notifyError);
    }
  }

  return toAdminOpeningDto(updated);
}

/**
 * Lists published openings belonging to active companies with active deadlines
 * for student opportunity discovery, enriched with eligibility & application status.
 * When `eligibilityStatus` is requested, evaluates eligibility BEFORE counting and paging.
 */
export async function listStudentOpenings({ studentId, query }) {
  const {
    page = 1,
    pageSize = 10,
    search,
    companyId,
    employmentType,
    workMode,
    eligibilityStatus,
    sortBy,
  } = query;
  const now = new Date();

  const where = {
    ...getAcceptingOpeningsWhere(now),
    ...(companyId ? { companyId } : {}),
    ...(employmentType ? { employmentType } : {}),
    ...(workMode ? { workMode } : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: "insensitive" } },
            { location: { contains: search, mode: "insensitive" } },
            { company: { name: { contains: search, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const orderBy =
    sortBy === "newest"
      ? [{ publishedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }]
      : [{ deadline: "asc" }, { id: "asc" }];

  const studentProfile = await prisma.studentProfile.findUnique({
    where: { id: studentId },
    include: { academics: true },
  });

  const STUDENT_OPENING_INCLUDE = {
    company: {
      include: {
        logoFile: { select: { id: true, storageKey: true, originalName: true, mimeType: true } },
      },
    },
    eligibleBranches: {
      include: { branch: { select: { id: true, name: true, code: true } } },
    },
  };

  let total = 0;
  let openings = [];
  const eligibilityByOpening = new Map();

  if (eligibilityStatus) {
    // Evaluate eligibility across all matching accepting openings BEFORE counting and paging
    const candidates = await prisma.opening.findMany({
      where,
      orderBy,
      select: {
        id: true,
        minCgpa: true,
        maxBacklogs: true,
        eligibleBatchYears: true,
        minSemester: true,
        maxSemester: true,
        eligibleBranches: { select: { branchId: true } },
      },
    });

    const matchedIds = [];
    for (const candidate of candidates) {
      const evaluation = studentProfile
        ? evaluateEligibility({
            studentProfile,
            academics: studentProfile.academics,
            opening: candidate,
          })
        : null;
      if (evaluation && evaluation.status === eligibilityStatus) {
        matchedIds.push(candidate.id);
        eligibilityByOpening.set(candidate.id, evaluation);
      }
    }

    total = matchedIds.length;
    const pageIds = matchedIds.slice((page - 1) * pageSize, page * pageSize);

    if (pageIds.length > 0) {
      const fetched = await prisma.opening.findMany({
        where: { id: { in: pageIds } },
        include: STUDENT_OPENING_INCLUDE,
      });
      const fetchedById = new Map(fetched.map((item) => [item.id, item]));
      openings = pageIds.map((id) => fetchedById.get(id)).filter(Boolean);
    }
  } else {
    [total, openings] = await Promise.all([
      prisma.opening.count({ where }),
      prisma.opening.findMany({
        where,
        include: STUDENT_OPENING_INCLUDE,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
  }

  const openingIds = openings.map((item) => item.id);
  const existingApplications =
    openingIds.length > 0
      ? await prisma.application.findMany({
          where: { studentId, openingId: { in: openingIds } },
          select: { id: true, openingId: true, status: true, submittedAt: true },
        })
      : [];

  const applicationByOpening = new Map(existingApplications.map((app) => [app.openingId, app]));

  const items = await Promise.all(
    openings.map((opening) => {
      const eligibility =
        eligibilityByOpening.get(opening.id) ??
        (studentProfile
          ? evaluateEligibility({
              studentProfile,
              academics: studentProfile.academics,
              opening,
            })
          : null);
      return toStudentOpeningDto(opening, {
        eligibility,
        application: applicationByOpening.get(opening.id) || null,
      });
    })
  );

  return buildPage({ items, total, page, pageSize });
}

/**
 * Retrieves a single student-visible opening (PUBLISHED, ACTIVE company, active deadline).
 */
export async function getStudentOpeningById({ studentId, openingId }) {
  const now = new Date();
  const [opening, studentProfile, application] = await Promise.all([
    prisma.opening.findFirst({
      where: {
        id: openingId,
        ...getAcceptingOpeningsWhere(now),
      },
      include: {
        company: {
          include: {
            logoFile: { select: { id: true, storageKey: true, originalName: true, mimeType: true } },
          },
        },
        eligibleBranches: {
          include: { branch: { select: { id: true, name: true, code: true } } },
        },
      },
    }),
    prisma.studentProfile.findUnique({
      where: { id: studentId },
      include: { academics: true },
    }),
    prisma.application.findUnique({
      where: { studentId_openingId: { studentId, openingId } },
      select: { id: true, status: true, submittedAt: true },
    }),
  ]);

  if (!opening) {
    throw new NotFoundError("Published opening not found");
  }

  const eligibility = studentProfile
    ? evaluateEligibility({
        studentProfile,
        academics: studentProfile.academics,
        opening,
      })
    : null;

  return toStudentOpeningDto(opening, { eligibility, application });
}
