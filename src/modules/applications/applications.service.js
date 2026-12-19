import { prisma } from "@/lib/prisma";
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import { buildPage } from "@/lib/pagination";
import { createSignedDownloadUrl } from "@/lib/storage";
import { parseInstituteDateInput } from "@/lib/validation";
import { recordAuditLog } from "@/modules/audit";
import { sendNotification } from "@/modules/notifications";
import { evaluateEligibility, getAcceptingOpeningsWhere } from "@/modules/eligibility";
import { verifyResumeOwnership } from "@/modules/resumes";
import { calculateProfileCompletion } from "@/modules/students";
import { toPublicCompanyDto } from "@/modules/companies";
import { SCHEDULABLE_APPLICATION_STATUSES } from "@/modules/interviews/interviews.constants";
import {
  BULK_ACTIONS,
  canRolePerformFinalDecision,
  canTransitionApplicationStatus,
  getAllowedApplicationActions,
  isFinalDecisionStatus,
  WITHDRAWABLE_APPLICATION_STATUSES,
} from "./applications.constants";

/**
 * @returns {{ type: import("@/generated/prisma/enums").NotificationType, title: string, message: string }}
 */
function getNotificationForStatusChange(newStatus, openingTitle, companyName) {
  switch (newStatus) {
    case "VERIFIED":
      return {
        type: "APPLICATION_VERIFIED",
        title: "Application Verified",
        message: `Your application for ${openingTitle} at ${companyName} has been verified.`,
      };
    case "SHORTLISTED":
      return {
        type: "APPLICATION_SHORTLISTED",
        title: "Application Shortlisted",
        message: `Congratulations! You have been shortlisted for ${openingTitle} at ${companyName}.`,
      };
    case "REJECTED":
      return {
        type: "APPLICATION_REJECTED",
        title: "Application Update",
        message: `Your application for ${openingTitle} at ${companyName} was not moved forward.`,
      };
    case "SELECTED":
    case "OFFERED":
    case "HIRED":
    case "NOT_SELECTED":
      return {
        type: "DECISION_UPDATED",
        title: "Recruitment Decision Updated",
        message: `Your recruitment status for ${openingTitle} at ${companyName} is now ${newStatus.replaceAll("_", " ")}.`,
      };
    default:
      return {
        type: "SYSTEM",
        title: "Application Status Updated",
        message: `Your application for ${openingTitle} at ${companyName} is now ${newStatus.replaceAll("_", " ")}.`,
      };
  }
}

async function signResumeAttachment(resume) {
  if (!resume?.file?.storageKey) return null;
  const signed = await createSignedDownloadUrl(resume.file.id);
  return {
    id: resume.id,
    title: resume.title,
    originalName: resume.file.originalName,
    mimeType: resume.file.mimeType,
    sizeBytes: Number(resume.file.sizeBytes),
    downloadUrl: signed.url,
    downloadUrlExpiresAt: signed.expiresAt,
  };
}

/**
 * Explicit allow-listed projection of `eligibilitySnapshot` for students.
 * Never exposes internal override metadata (`overrides`, `actorId`, `actorEmail`,
 * `reason`, `overriddenAt`), internal record IDs, or private storage keys.
 */
function toStudentEligibilitySnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object") return null;

  const criteria = snapshot.criteria && typeof snapshot.criteria === "object" ? snapshot.criteria : null;
  const student = snapshot.student && typeof snapshot.student === "object" ? snapshot.student : null;
  const openingSnap =
    snapshot.openingSnapshot && typeof snapshot.openingSnapshot === "object"
      ? snapshot.openingSnapshot
      : null;
  const studentSnap =
    snapshot.studentSnapshot && typeof snapshot.studentSnapshot === "object"
      ? snapshot.studentSnapshot
      : null;
  const resumeSnap =
    snapshot.resumeSnapshot && typeof snapshot.resumeSnapshot === "object"
      ? snapshot.resumeSnapshot
      : null;

  return {
    evaluatedAt: snapshot.evaluatedAt ?? null,
    ...(criteria
      ? {
          criteria: {
            minCgpa: criteria.minCgpa ?? null,
            maxBacklogs: criteria.maxBacklogs ?? null,
            eligibleBatchYears: Array.isArray(criteria.eligibleBatchYears)
              ? criteria.eligibleBatchYears
              : [],
            minSemester: criteria.minSemester ?? null,
            maxSemester: criteria.maxSemester ?? null,
            eligibleBranchIds: Array.isArray(criteria.eligibleBranchIds)
              ? criteria.eligibleBranchIds
              : [],
          },
        }
      : {}),
    ...(student
      ? {
          student: {
            branchId: student.branchId ?? null,
            batchYear: student.batchYear ?? null,
            currentSemester: student.currentSemester ?? null,
            gradeScale: student.gradeScale ?? null,
            rawScore: student.rawScore ?? student.percentageOrCgpa ?? null,
            percentageOrCgpa: student.percentageOrCgpa ?? null,
            backlogs: student.backlogs ?? null,
            academicVerificationStatus: student.academicVerificationStatus ?? null,
          },
        }
      : {}),
    ...(openingSnap
      ? {
          openingSnapshot: {
            id: openingSnap.id ?? null,
            title: openingSnap.title ?? null,
            companyId: openingSnap.companyId ?? null,
            companyName: openingSnap.companyName ?? null,
            employmentType: openingSnap.employmentType ?? null,
            workMode: openingSnap.workMode ?? null,
            location: openingSnap.location ?? null,
            compensation: openingSnap.compensation ?? null,
            deadline: openingSnap.deadline ?? null,
          },
        }
      : {}),
    ...(studentSnap
      ? {
          studentSnapshot: {
            enrollmentNumber: studentSnap.enrollmentNumber ?? null,
            fullName: studentSnap.fullName ?? null,
            email: studentSnap.email ?? null,
            phone: studentSnap.phone ?? null,
            branchId: studentSnap.branchId ?? null,
            branchCode: studentSnap.branchCode ?? null,
            branchName: studentSnap.branchName ?? null,
            batchYear: studentSnap.batchYear ?? null,
            currentSemester: studentSnap.currentSemester ?? null,
          },
        }
      : {}),
    ...(resumeSnap
      ? {
          resumeSnapshot: {
            resumeId: resumeSnap.resumeId ?? null,
            title: resumeSnap.title ?? null,
            fileId: resumeSnap.fileId ?? null,
            originalName: resumeSnap.originalName ?? null,
            mimeType: resumeSnap.mimeType ?? null,
            sizeBytes: resumeSnap.sizeBytes ?? null,
          },
        }
      : {}),
  };
}

/**
 * Student-safe application DTO. Never exposes internal admin notes,
 * override actor emails/reasons, private staff remarks, confidential company
 * contact info, storage keys, or internal interview feedback.
 */
async function toStudentApplicationDto(
  application,
  { includeDetails = false, studentUserId = null } = {}
) {
  const company = application.opening?.company
    ? await toPublicCompanyDto(application.opening.company)
    : null;

  const resume = includeDetails ? await signResumeAttachment(application.resume) : undefined;
  const ownerUserId = studentUserId ?? application.student?.userId ?? null;

  return {
    id: application.id,
    openingId: application.openingId,
    resumeId: application.resumeId,
    status: application.status,
    eligibilityStatus: application.eligibilityStatus,
    eligibilityReasons: application.eligibilityReasons ?? [],
    canWithdraw: WITHDRAWABLE_APPLICATION_STATUSES.includes(application.status),
    submittedAt: application.submittedAt,
    updatedAt: application.updatedAt,
    opening: application.opening
      ? {
          id: application.opening.id,
          title: application.opening.title,
          employmentType: application.opening.employmentType,
          workMode: application.opening.workMode,
          location: application.opening.location,
          compensation: application.opening.compensation,
          deadline: application.opening.deadline,
          status: application.opening.status,
          company,
        }
      : null,
    ...(includeDetails
      ? {
          eligibilitySnapshot: toStudentEligibilitySnapshot(application.eligibilitySnapshot),
          resume,
          statusHistory: (application.statusHistory || []).map((entry) => {
            const isStudentOwnEvent =
              (entry.oldStatus === null && entry.newStatus === "SUBMITTED") ||
              (entry.newStatus === "WITHDRAWN" &&
                ownerUserId !== null &&
                entry.changedBy === ownerUserId);
            return {
              id: entry.id,
              oldStatus: entry.oldStatus,
              newStatus: entry.newStatus,
              ...(isStudentOwnEvent && entry.remarks ? { remarks: entry.remarks } : {}),
              createdAt: entry.createdAt,
            };
          }),
          interviews: (application.interviews || []).map((interview) => ({
            id: interview.id,
            roundNumber: interview.roundNumber,
            title: interview.title,
            scheduledAt: interview.scheduledAt,
            endAt: interview.endAt,
            mode: interview.mode,
            venue: interview.venue,
            meetingLink: interview.meetingLink,
            instructions: interview.instructions,
            status: interview.status,
          })),
        }
      : {}),
  };
}

/**
 * Admin/HR application DTO with full snapshots, history, and role-filtered actions.
 */
async function toAdminApplicationDto(application, role, { includeDetails = false } = {}) {
  const resume = includeDetails ? await signResumeAttachment(application.resume) : undefined;
  const canReadFeedback = canRolePerformFinalDecision(role);
  const snapshot = application.eligibilitySnapshot || {};

  return {
    id: application.id,
    studentId: application.studentId,
    openingId: application.openingId,
    resumeId: application.resumeId,
    status: application.status,
    eligibilityStatus: application.eligibilityStatus,
    eligibilityReasons: application.eligibilityReasons ?? [],
    submittedAt: application.submittedAt,
    updatedAt: application.updatedAt,
    allowedActions: getAllowedApplicationActions(application, role),
    student: application.student
      ? {
          id: application.student.id,
          enrollmentNumber: application.student.enrollmentNumber,
          fullName: application.student.fullName,
          email: application.student.user?.email ?? snapshot?.studentSnapshot?.email ?? null,
          phone: application.student.phone,
          batchYear: application.student.batchYear,
          currentSemester: application.student.currentSemester,
          branch: application.student.branch
            ? {
                id: application.student.branch.id,
                name: application.student.branch.name,
                code: application.student.branch.code,
              }
            : null,
        }
      : null,
    opening: application.opening
      ? {
          id: application.opening.id,
          title: application.opening.title,
          status: application.opening.status,
          employmentType: application.opening.employmentType,
          workMode: application.opening.workMode,
          deadline: application.opening.deadline,
          company: application.opening.company
            ? {
                id: application.opening.company.id,
                name: application.opening.company.name,
                status: application.opening.company.status,
              }
            : null,
        }
      : null,
    ...(includeDetails
      ? {
          eligibilitySnapshot: application.eligibilitySnapshot,
          academics: (application.student?.academics || []).map((record) => ({
            id: record.id,
            qualification: record.qualification,
            institution: record.institution,
            boardOrUniversity: record.boardOrUniversity,
            passingYear: record.passingYear,
            percentageOrCgpa: Number(record.percentageOrCgpa),
            gradeScale: record.gradeScale ?? null,
            backlogs: record.backlogs,
            verificationStatus: record.verificationStatus,
          })),
          resume,
          statusHistory: (application.statusHistory || []).map((entry) => ({
            id: entry.id,
            oldStatus: entry.oldStatus,
            newStatus: entry.newStatus,
            remarks: entry.remarks,
            createdAt: entry.createdAt,
            changedBy: entry.changedByUser
              ? {
                  id: entry.changedByUser.id,
                  email: entry.changedByUser.email,
                  role: entry.changedByUser.role,
                }
              : null,
          })),
          interviews: (application.interviews || []).map((interview) => ({
            id: interview.id,
            roundNumber: interview.roundNumber,
            title: interview.title,
            scheduledAt: interview.scheduledAt,
            endAt: interview.endAt,
            mode: interview.mode,
            venue: interview.venue,
            meetingLink: interview.meetingLink,
            instructions: interview.instructions,
            status: interview.status,
            ...(canReadFeedback
              ? {
                  feedbacks: (interview.feedbacks || []).map((item) => ({
                    id: item.id,
                    rating: item.rating != null ? Number(item.rating) : null,
                    feedback: item.feedback,
                    recommendation: item.recommendation,
                    createdAt: item.createdAt,
                    submittedBy: item.submittedByUser
                      ? {
                          id: item.submittedByUser.id,
                          email: item.submittedByUser.email,
                          role: item.submittedByUser.role,
                        }
                      : null,
                  })),
                }
              : {}),
          })),
        }
      : {
          cgpa: snapshot?.student?.percentageOrCgpa ?? null,
          backlogs: snapshot?.student?.backlogs ?? null,
        }),
  };
}

const STUDENT_APPLICATION_DETAIL_INCLUDE = {
  student: { select: { userId: true } },
  opening: {
    include: {
      company: {
        include: {
          logoFile: { select: { id: true, storageKey: true, originalName: true, mimeType: true } },
        },
      },
    },
  },
  resume: {
    include: {
      file: { select: { id: true, storageKey: true, originalName: true, mimeType: true, sizeBytes: true } },
    },
  },
  statusHistory: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      oldStatus: true,
      newStatus: true,
      changedBy: true,
      remarks: true,
      createdAt: true,
    },
  },
  interviews: {
    orderBy: [{ scheduledAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      roundNumber: true,
      title: true,
      scheduledAt: true,
      endAt: true,
      mode: true,
      venue: true,
      meetingLink: true,
      instructions: true,
      status: true,
    },
  },
};

function computeInterviewCounts(interviews = []) {
  return {
    active: interviews.filter((iv) => ["SCHEDULED", "RESCHEDULED"].includes(iv.status)).length,
    completed: interviews.filter((iv) => iv.status === "COMPLETED").length,
  };
}

/**
 * Submits a student's application to an active published opening inside an
 * atomic transaction with row locks and full revalidation (publication, active
 * company, deadline, profile completion, academic eligibility, resume ownership,
 * and duplicate protection).
 */
export async function applyToOpening({ user, studentProfile, openingId, resumeId }) {
  const preRead = await prisma.opening.findUnique({
    where: { id: openingId },
    select: { id: true, companyId: true },
  });

  if (!preRead) {
    throw new NotFoundError("Opening not found");
  }

  let createdApplication;
  let openingTitle = "";
  let companyName = "";

  try {
    createdApplication = await prisma.$transaction(async (tx) => {
      // Global lock order: companies (FOR SHARE) -> openings (FOR SHARE) -> student_profiles (FOR SHARE)
      await tx.$queryRaw`SELECT id FROM companies WHERE id = ${preRead.companyId}::uuid FOR SHARE`;
      await tx.$queryRaw`SELECT id FROM openings WHERE id = ${openingId}::uuid FOR SHARE`;
      await tx.$queryRaw`SELECT id FROM student_profiles WHERE id = ${studentProfile.id}::uuid FOR SHARE`;

      const [opening, fullProfile] = await Promise.all([
        tx.opening.findUnique({
          where: { id: openingId },
          include: {
            company: {
              select: { id: true, name: true, status: true },
            },
            eligibleBranches: { select: { branchId: true } },
          },
        }),
        tx.studentProfile.findUnique({
          where: { id: studentProfile.id },
          include: {
            branch: { select: { id: true, name: true, code: true } },
            academics: true,
          },
        }),
      ]);

      if (!fullProfile) {
        throw new NotFoundError("Student profile not found. Please complete your profile first.");
      }

      if (!opening) {
        throw new NotFoundError("Opening not found");
      }

      if (opening.companyId !== preRead.companyId) {
        throw new ConflictError("Opening was modified concurrently; please retry");
      }

      const completion = calculateProfileCompletion(fullProfile, fullProfile.academics);
      if (!completion.completed) {
        throw new ValidationError(
          "Complete your mandatory student profile and academic records before applying",
          completion.missingFields.map((field) => ({
            path: field,
            message: `${field} is required`,
          }))
        );
      }

      if (opening.status !== "PUBLISHED") {
        throw new ConflictError("This opening is not currently accepting applications");
      }

      if (opening.company?.status !== "ACTIVE") {
        throw new ConflictError("The recruiting company for this opening is inactive");
      }

      if (opening.deadline <= new Date()) {
        throw new ConflictError("The application deadline for this opening has passed");
      }

      // Re-verify resume ownership and READY status inside the transaction
      const resume = await verifyResumeOwnership(fullProfile.id, resumeId, tx);

      // Deterministic eligibility check using locked academic snapshot
      const evaluation = evaluateEligibility({
        studentProfile: fullProfile,
        academics: fullProfile.academics,
        opening,
      });

      if (evaluation.status === "INELIGIBLE") {
        throw new AppError(
          "You are not eligible to apply for this opening",
          403,
          "ELIGIBILITY_NOT_MET",
          evaluation.reasons
        );
      }

      const duplicate = await tx.application.findUnique({
        where: {
          studentId_openingId: {
            studentId: fullProfile.id,
            openingId: opening.id,
          },
        },
        select: { id: true },
      });

      if (duplicate) {
        throw new ConflictError("You have already applied to this opening");
      }

      const snapshot = {
        ...evaluation.snapshot,
        openingSnapshot: {
          id: opening.id,
          title: opening.title,
          companyId: opening.company.id,
          companyName: opening.company.name,
          employmentType: opening.employmentType,
          workMode: opening.workMode,
          location: opening.location,
          compensation: opening.compensation,
          deadline: opening.deadline.toISOString(),
        },
        studentSnapshot: {
          enrollmentNumber: fullProfile.enrollmentNumber,
          fullName: fullProfile.fullName,
          email: user.email,
          phone: fullProfile.phone,
          branchId: fullProfile.branchId,
          branchCode: fullProfile.branch?.code ?? null,
          branchName: fullProfile.branch?.name ?? null,
          batchYear: fullProfile.batchYear,
          currentSemester: fullProfile.currentSemester,
        },
        academicsSnapshot: fullProfile.academics.map((a) => ({
          id: a.id,
          qualification: a.qualification,
          institution: a.institution,
          boardOrUniversity: a.boardOrUniversity,
          passingYear: a.passingYear,
          percentageOrCgpa: Number(a.percentageOrCgpa),
          gradeScale: a.gradeScale ?? null,
          backlogs: a.backlogs,
          verificationStatus: a.verificationStatus,
        })),
        resumeSnapshot: {
          resumeId: resume.id,
          title: resume.title,
          fileId: resume.file?.id ?? null,
          originalName: resume.file?.originalName ?? null,
          mimeType: resume.file?.mimeType ?? null,
          sizeBytes: resume.file?.sizeBytes != null ? Number(resume.file.sizeBytes) : null,
        },
      };

      const app = await tx.application.create({
        data: {
          studentId: fullProfile.id,
          openingId: opening.id,
          resumeId: resume.id,
          eligibilityStatus: evaluation.status,
          eligibilityReasons: evaluation.reasons,
          eligibilitySnapshot: snapshot,
          status: "SUBMITTED",
        },
      });

      await tx.applicationStatusHistory.create({
        data: {
          applicationId: app.id,
          oldStatus: null,
          newStatus: "SUBMITTED",
          changedBy: user.id,
          remarks: "Application submitted",
        },
      });

      await recordAuditLog({
        tx,
        actorId: user.id,
        action: "APPLICATION_SUBMITTED",
        entityType: "Application",
        entityId: app.id,
        newValues: {
          openingId: opening.id,
          resumeId: resume.id,
          eligibilityStatus: app.eligibilityStatus,
          status: app.status,
        },
      });

      openingTitle = opening.title;
      companyName = opening.company.name;

      return tx.application.findUnique({
        where: { id: app.id },
        include: STUDENT_APPLICATION_DETAIL_INCLUDE,
      });
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      throw new ConflictError("You have already applied to this opening");
    }
    throw error;
  }

  await sendNotification({
    userId: user.id,
    title: "Application Submitted",
    message: `Your application for ${openingTitle} at ${companyName} was submitted successfully.`,
    type: "APPLICATION_SUBMITTED",
    entityType: "Application",
    entityId: createdApplication.id,
  });

  return toStudentApplicationDto(createdApplication, {
    includeDetails: true,
    studentUserId: user.id,
  });
}

/**
 * Lists applications belonging solely to the authenticated student.
 */
export async function listStudentApplications({ studentId, query }) {
  const { page = 1, pageSize = 10, status } = query;
  const where = {
    studentId,
    ...(status ? { status } : {}),
  };

  const [total, applications] = await Promise.all([
    prisma.application.count({ where }),
    prisma.application.findMany({
      where,
      include: {
        opening: {
          include: {
            company: {
              include: {
                logoFile: { select: { id: true, storageKey: true, originalName: true, mimeType: true } },
              },
            },
          },
        },
      },
      orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  const items = await Promise.all(
    applications.map((app) => toStudentApplicationDto(app, { includeDetails: false }))
  );

  return buildPage({ items, total, page, pageSize });
}

/**
 * Fetches full student-safe details for a single application after strict ownership check.
 */
export async function getStudentApplicationById({ studentId, applicationId }) {
  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    include: STUDENT_APPLICATION_DETAIL_INCLUDE,
  });

  if (!application) {
    throw new NotFoundError("Application not found");
  }

  if (application.studentId !== studentId) {
    throw new ForbiddenError("You do not have permission to view this application");
  }

  return toStudentApplicationDto(application, {
    includeDetails: true,
    studentUserId: application.student?.userId ?? null,
  });
}

/**
 * Withdraws an application owned by the student if allowed by policy.
 * Serializes against concurrent transitions and interviews, preserves record
 * and history, cancels only active (SCHEDULED/RESCHEDULED) interviews, and
 * leaves COMPLETED interviews untouched.
 */
export async function withdrawStudentApplication({ userId, studentId, applicationId, remarks }) {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM applications WHERE id = ${applicationId}::uuid FOR UPDATE`;

    const existing = await tx.application.findUnique({
      where: { id: applicationId },
      select: { id: true, studentId: true, status: true },
    });

    if (!existing) {
      throw new NotFoundError("Application not found");
    }

    if (existing.studentId !== studentId) {
      throw new ForbiddenError("You cannot withdraw another student's application");
    }

    if (!WITHDRAWABLE_APPLICATION_STATUSES.includes(existing.status)) {
      throw new ConflictError(
        `Applications in ${existing.status} status cannot be withdrawn`
      );
    }

    const updated = await tx.application.updateMany({
      where: {
        id: applicationId,
        studentId,
        status: existing.status,
      },
      data: { status: "WITHDRAWN" },
    });

    if (updated.count !== 1) {
      throw new ConflictError("Application was modified concurrently; please retry");
    }

    await tx.applicationStatusHistory.create({
      data: {
        applicationId,
        oldStatus: existing.status,
        newStatus: "WITHDRAWN",
        changedBy: userId,
        remarks: remarks || "Withdrawn by student",
      },
    });

    // Cancel any open scheduled/rescheduled interviews; preserve completed rounds
    await tx.interview.updateMany({
      where: {
        applicationId,
        status: { in: ["SCHEDULED", "RESCHEDULED"] },
      },
      data: { status: "CANCELLED" },
    });

    await recordAuditLog({
      tx,
      actorId: userId,
      action: "APPLICATION_WITHDRAWN",
      entityType: "Application",
      entityId: applicationId,
      oldValues: { status: existing.status },
      newValues: { status: "WITHDRAWN" },
      metadata: { remarks: remarks || null },
    });
  });

  return getStudentApplicationById({ studentId, applicationId });
}

function buildAdminApplicationsWhere(query) {
  const {
    search,
    companyId,
    openingId,
    branchId,
    batchYear,
    status,
    schedulable,
    eligibilityStatus,
    submittedDate,
    submittedFrom,
    submittedTo,
  } = query;

  const submittedAtFilter = {};
  if (submittedDate) {
    const start = parseInstituteDateInput(submittedDate, { endOfDay: false });
    const end = parseInstituteDateInput(submittedDate, { endOfDay: true });
    if (start && end) {
      submittedAtFilter.gte = start;
      submittedAtFilter.lte = end;
    }
  } else {
    if (submittedFrom) {
      const parsedFrom =
        submittedFrom instanceof Date
          ? submittedFrom
          : parseInstituteDateInput(submittedFrom, { endOfDay: false });
      if (parsedFrom) submittedAtFilter.gte = parsedFrom;
    }
    if (submittedTo) {
      const parsedTo =
        submittedTo instanceof Date
          ? submittedTo
          : parseInstituteDateInput(submittedTo, { endOfDay: true });
      if (parsedTo) submittedAtFilter.lte = parsedTo;
    }
  }

  let statusFilter;
  if (schedulable === true) {
    if (status) {
      statusFilter = SCHEDULABLE_APPLICATION_STATUSES.includes(status) ? status : { in: [] };
    } else {
      statusFilter = { in: SCHEDULABLE_APPLICATION_STATUSES };
    }
  } else if (status) {
    statusFilter = status;
  }

  return {
    ...(openingId ? { openingId } : {}),
    ...(statusFilter !== undefined ? { status: statusFilter } : {}),
    ...(eligibilityStatus ? { eligibilityStatus } : {}),
    ...(Object.keys(submittedAtFilter).length > 0 ? { submittedAt: submittedAtFilter } : {}),
    ...(companyId ? { opening: { companyId } } : {}),
    ...(branchId || batchYear
      ? {
          student: {
            ...(branchId ? { branchId } : {}),
            ...(batchYear ? { batchYear } : {}),
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { student: { fullName: { contains: search, mode: "insensitive" } } },
            { student: { enrollmentNumber: { contains: search, mode: "insensitive" } } },
            { student: { user: { email: { contains: search, mode: "insensitive" } } } },
            { opening: { title: { contains: search, mode: "insensitive" } } },
            { opening: { company: { name: { contains: search, mode: "insensitive" } } } },
          ],
        }
      : {}),
  };
}

/**
 * Paginated admin application listing with multi-dimensional filters.
 */
export async function listAdminApplications({ role, query }) {
  const { page = 1, pageSize = 10 } = query;
  const where = buildAdminApplicationsWhere(query);

  const [total, applications] = await Promise.all([
    prisma.application.count({ where }),
    prisma.application.findMany({
      where,
      include: {
        student: {
          include: {
            user: { select: { email: true } },
            branch: { select: { id: true, name: true, code: true } },
          },
        },
        opening: {
          include: {
            company: { select: { id: true, name: true, status: true } },
          },
        },
        interviews: { select: { status: true } },
      },
      orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  const items = await Promise.all(
    applications.map((app) => toAdminApplicationDto(app, role, { includeDetails: false }))
  );

  return buildPage({ items, total, page, pageSize });
}

/**
 * Retrieves full application profile for admin/HR review.
 */
export async function getAdminApplicationById({ applicationId, role }) {
  const includeFeedback = canRolePerformFinalDecision(role);
  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    include: {
      student: {
        include: {
          user: { select: { email: true } },
          branch: { select: { id: true, name: true, code: true } },
          academics: { orderBy: [{ passingYear: "desc" }, { createdAt: "desc" }] },
        },
      },
      opening: {
        include: {
          company: { select: { id: true, name: true, status: true } },
        },
      },
      resume: {
        include: {
          file: { select: { id: true, storageKey: true, originalName: true, mimeType: true, sizeBytes: true } },
        },
      },
      statusHistory: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        include: {
          changedByUser: { select: { id: true, email: true, role: true } },
        },
      },
      interviews: {
        orderBy: [{ roundNumber: "asc" }, { scheduledAt: "asc" }, { id: "asc" }],
        ...(includeFeedback
          ? {
              include: {
                feedbacks: {
                  orderBy: { createdAt: "desc" },
                  include: {
                    submittedByUser: { select: { id: true, email: true, role: true } },
                  },
                },
              },
            }
          : {}),
      },
    },
  });

  if (!application) {
    throw new NotFoundError("Application not found");
  }

  return toAdminApplicationDto(application, role, { includeDetails: true });
}

async function applySingleTransition({
  applicationId,
  user,
  targetStatus,
  remarks,
  nextEligibilityStatus = undefined,
  allowedFromStatuses = null,
}) {
  if (isFinalDecisionStatus(targetStatus) && !canRolePerformFinalDecision(user.role)) {
    throw new ForbiddenError("Only ADMIN or SUPER_ADMIN may record final recruitment decisions");
  }

  // Capture expected state before locking so two overlapping writers cannot both
  // apply conflicting transitions (optimistic check + pessimistic row lock).
  const expected = await prisma.application.findUnique({
    where: { id: applicationId },
    select: { id: true, status: true, eligibilityStatus: true },
  });

  if (!expected) {
    throw new NotFoundError("Application not found");
  }

  const outcome = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM applications WHERE id = ${applicationId}::uuid FOR UPDATE`;

    const application = await tx.application.findUnique({
      where: { id: applicationId },
      include: {
        student: { select: { id: true, userId: true, fullName: true } },
        opening: { include: { company: { select: { name: true } } } },
        interviews: { select: { status: true } },
      },
    });

    if (!application) {
      throw new NotFoundError("Application not found");
    }

    if (
      application.status !== expected.status ||
      application.eligibilityStatus !== expected.eligibilityStatus
    ) {
      throw new ConflictError("Application was modified concurrently; please retry");
    }

    if (allowedFromStatuses && !allowedFromStatuses.includes(application.status)) {
      throw new ConflictError(
        `Cannot flag application for review from ${application.status} status`
      );
    }

    if (
      ["VERIFIED", "SHORTLISTED"].includes(targetStatus) &&
      application.eligibilityStatus !== "ELIGIBLE" &&
      nextEligibilityStatus !== "ELIGIBLE"
    ) {
      throw new ConflictError(
        `Cannot move application to ${targetStatus} while eligibility status is ${application.eligibilityStatus}`
      );
    }

    const eligibilityUnchanged =
      nextEligibilityStatus === undefined || nextEligibilityStatus === application.eligibilityStatus;

    if (targetStatus === application.status && eligibilityUnchanged) {
      throw new ConflictError(
        nextEligibilityStatus !== undefined
          ? `Application is already in ${targetStatus} status with eligibility ${application.eligibilityStatus}`
          : `Application is already in ${targetStatus} status`
      );
    }

    if (
      targetStatus !== application.status &&
      !canTransitionApplicationStatus(application.status, targetStatus)
    ) {
      throw new ConflictError(
        `Invalid application status transition from ${application.status} to ${targetStatus}`
      );
    }

    // Keep application & interview statuses synchronized (PV-04)
    const interviewCounts = computeInterviewCounts(application.interviews);
    if (targetStatus === "INTERVIEW_SCHEDULED" && interviewCounts.active === 0) {
      throw new ConflictError(
        "Schedule an interview round via POST /api/v1/admin/interviews before moving to INTERVIEW_SCHEDULED"
      );
    }
    if (
      targetStatus === "INTERVIEW_COMPLETED" &&
      (interviewCounts.active > 0 || interviewCounts.completed === 0)
    ) {
      throw new ConflictError(
        "Complete all active interview rounds before moving to INTERVIEW_COMPLETED"
      );
    }

    const updated = await tx.application.updateMany({
      where: {
        id: application.id,
        status: application.status,
        eligibilityStatus: application.eligibilityStatus,
      },
      data: {
        status: targetStatus,
        ...(nextEligibilityStatus !== undefined ? { eligibilityStatus: nextEligibilityStatus } : {}),
      },
    });

    if (updated.count !== 1) {
      throw new ConflictError("Application was modified concurrently; please retry");
    }

    await tx.applicationStatusHistory.create({
      data: {
        applicationId: application.id,
        oldStatus: application.status,
        newStatus: targetStatus,
        changedBy: user.id,
        remarks: remarks ?? null,
      },
    });

    await recordAuditLog({
      tx,
      actorId: user.id,
      action: `APPLICATION_${targetStatus}`,
      entityType: "Application",
      entityId: application.id,
      oldValues: {
        status: application.status,
        eligibilityStatus: application.eligibilityStatus,
      },
      newValues: {
        status: targetStatus,
        eligibilityStatus: nextEligibilityStatus ?? application.eligibilityStatus,
      },
      metadata: { remarks: remarks ?? null },
    });

    return {
      previousStatus: application.status,
      studentName: application.student?.fullName ?? null,
      studentUserId: application.student?.userId ?? null,
      openingTitle: application.opening?.title || "Opening",
      companyName: application.opening?.company?.name || "Company",
    };
  });

  // Notify strictly after transaction commit (losing concurrent writes never notify)
  if (outcome.studentUserId) {
    const notification = getNotificationForStatusChange(
      targetStatus,
      outcome.openingTitle,
      outcome.companyName
    );
    await sendNotification({
      userId: outcome.studentUserId,
      ...notification,
      entityType: "Application",
      entityId: applicationId,
    });
  }

  return outcome;
}

/**
 * Transitions a single application status on admin/HR review.
 */
export async function updateApplicationStatus({ applicationId, user, targetStatus, remarks }) {
  await applySingleTransition({ applicationId, user, targetStatus, remarks });
  return getAdminApplicationById({ applicationId, role: user.role });
}

/**
 * Handles application verification outcomes (`VERIFIED`, `NEEDS_REVIEW`, `REJECTED`).
 */
export async function verifyApplication({ applicationId, user, outcome, remarks }) {
  if (outcome === "VERIFIED") {
    await applySingleTransition({
      applicationId,
      user,
      targetStatus: "VERIFIED",
      remarks: remarks || "Application verified",
    });
  } else if (outcome === "REJECTED") {
    await applySingleTransition({
      applicationId,
      user,
      targetStatus: "REJECTED",
      remarks: remarks || "Rejected during verification",
    });
  } else {
    await applySingleTransition({
      applicationId,
      user,
      targetStatus: "UNDER_REVIEW",
      nextEligibilityStatus: "NEEDS_REVIEW",
      allowedFromStatuses: ["SUBMITTED", "UNDER_REVIEW", "VERIFIED", "ON_HOLD"],
      remarks: remarks || "Flagged for review",
    });
  }

  return getAdminApplicationById({ applicationId, role: user.role });
}

/**
 * Executes a bulk review action across multiple applications, explicitly
 * deduplicating repeated IDs, rechecking permissions and state atomically per
 * row, and returning one outcome per logical target.
 */
export async function bulkReviewApplications({ user, applicationIds, action, remarks }) {
  const config = BULK_ACTIONS[action];
  if (!config) {
    throw new ValidationError("Unsupported bulk action");
  }

  if (config.requiresFinalRole && !canRolePerformFinalDecision(user.role)) {
    throw new ForbiddenError("Only ADMIN or SUPER_ADMIN may perform final recruitment actions");
  }

  const uniqueIds = [...new Set(applicationIds)];
  const duplicatesRemoved = applicationIds.length - uniqueIds.length;

  const metaRows = await prisma.application.findMany({
    where: { id: { in: uniqueIds } },
    select: {
      id: true,
      status: true,
      student: { select: { fullName: true } },
    },
  });
  const metaById = new Map(metaRows.map((item) => [item.id, item]));

  const results = [];
  let succeeded = 0;
  let failed = 0;

  for (const applicationId of uniqueIds) {
    const fallbackMeta = metaById.get(applicationId) ?? null;

    try {
      const outcome = await applySingleTransition({
        applicationId,
        user,
        targetStatus: config.targetStatus,
        nextEligibilityStatus: config.setsNeedsReview ? "NEEDS_REVIEW" : undefined,
        allowedFromStatuses: config.setsNeedsReview
          ? ["SUBMITTED", "UNDER_REVIEW", "VERIFIED", "ON_HOLD"]
          : null,
        remarks: remarks || config.label,
      });
      succeeded += 1;
      results.push({
        applicationId,
        studentName: outcome.studentName ?? fallbackMeta?.student?.fullName ?? null,
        success: true,
        previousStatus: outcome.previousStatus,
        status: config.targetStatus,
        error: null,
      });
    } catch (error) {
      failed += 1;
      results.push({
        applicationId,
        studentName: fallbackMeta?.student?.fullName ?? null,
        success: false,
        previousStatus: fallbackMeta?.status ?? null,
        status: fallbackMeta?.status ?? null,
        error: error instanceof Error ? error.message : "Unable to update application",
      });
    }
  }

  return {
    action,
    summary: {
      requested: uniqueIds.length,
      received: applicationIds.length,
      duplicatesRemoved,
      succeeded,
      failed,
    },
    results,
  };
}

/**
 * Overrides an application's eligibility status (ADMIN / SUPER_ADMIN only),
 * serializing concurrent writes inside a single transaction, preserving the
 * original evaluation snapshot, and recording an audit trail.
 */
export async function overrideApplicationEligibility({ applicationId, user, eligibilityStatus, reason }) {
  if (!canRolePerformFinalDecision(user.role)) {
    throw new ForbiddenError("Only ADMIN or SUPER_ADMIN may override eligibility");
  }

  const expected = await prisma.application.findUnique({
    where: { id: applicationId },
    select: { id: true, eligibilityStatus: true },
  });

  if (!expected) {
    throw new NotFoundError("Application not found");
  }

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM applications WHERE id = ${applicationId}::uuid FOR UPDATE`;

    const existing = await tx.application.findUnique({
      where: { id: applicationId },
      select: {
        id: true,
        eligibilityStatus: true,
        eligibilitySnapshot: true,
      },
    });

    if (!existing) {
      throw new NotFoundError("Application not found");
    }

    if (existing.eligibilityStatus !== expected.eligibilityStatus) {
      throw new ConflictError("Application eligibility was modified concurrently; please retry");
    }

    const previousStatus = existing.eligibilityStatus;
    const currentSnapshot =
      existing.eligibilitySnapshot && typeof existing.eligibilitySnapshot === "object"
        ? existing.eligibilitySnapshot
        : {};
    const existingOverrides = Array.isArray(currentSnapshot.overrides)
      ? currentSnapshot.overrides
      : [];

    const nextSnapshot = {
      ...currentSnapshot,
      overrides: [
        ...existingOverrides,
        {
          previousStatus,
          newStatus: eligibilityStatus,
          actorId: user.id,
          actorEmail: user.email,
          reason,
          overriddenAt: new Date().toISOString(),
        },
      ],
    };

    const updated = await tx.application.updateMany({
      where: {
        id: applicationId,
        eligibilityStatus: previousStatus,
      },
      data: {
        eligibilityStatus,
        eligibilitySnapshot: nextSnapshot,
      },
    });

    if (updated.count !== 1) {
      throw new ConflictError("Application eligibility was modified concurrently; please retry");
    }

    await recordAuditLog({
      tx,
      actorId: user.id,
      action: "ELIGIBILITY_OVERRIDDEN",
      entityType: "Application",
      entityId: applicationId,
      oldValues: { eligibilityStatus: previousStatus },
      newValues: { eligibilityStatus },
      metadata: { reason },
    });
  });

  return getAdminApplicationById({ applicationId, role: user.role });
}

/**
 * Aggregates overview metrics, 7-day application volume, upcoming interviews,
 * and recent applications for the admin dashboard.
 */
export async function getAdminDashboardSummary(role) {
  const now = new Date();
  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);
  sevenDaysAgo.setUTCHours(0, 0, 0, 0);

  const [
    activeCompanies,
    liveOpenings,
    totalApplications,
    scheduledInterviewsCount,
    recentVolumeRows,
    upcomingInterviews,
    recentApplications,
  ] = await Promise.all([
    prisma.company.count({ where: { status: "ACTIVE" } }),
    prisma.opening.count({ where: getAcceptingOpeningsWhere(now) }),
    prisma.application.count(),
    prisma.interview.count({ where: { status: { in: ["SCHEDULED", "RESCHEDULED"] } } }),
    prisma.application.findMany({
      where: { submittedAt: { gte: sevenDaysAgo } },
      select: { submittedAt: true },
    }),
    prisma.interview.findMany({
      where: { status: { in: ["SCHEDULED", "RESCHEDULED"] }, scheduledAt: { gte: now } },
      orderBy: [{ scheduledAt: "asc" }, { id: "asc" }],
      take: 5,
      include: {
        application: {
          include: {
            student: { select: { fullName: true } },
            opening: { select: { title: true, company: { select: { name: true } } } },
          },
        },
      },
    }),
    prisma.application.findMany({
      orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
      take: 5,
      include: {
        student: {
          include: {
            user: { select: { email: true } },
            branch: { select: { id: true, name: true, code: true } },
          },
        },
        opening: {
          include: {
            company: { select: { id: true, name: true, status: true } },
          },
        },
        interviews: { select: { status: true } },
      },
    }),
  ]);

  const countsByDate = new Map();
  for (let i = 0; i < 7; i += 1) {
    const day = new Date(sevenDaysAgo);
    day.setUTCDate(sevenDaysAgo.getUTCDate() + i);
    countsByDate.set(day.toISOString().slice(0, 10), 0);
  }
  for (const row of recentVolumeRows) {
    const key = row.submittedAt.toISOString().slice(0, 10);
    if (countsByDate.has(key)) {
      countsByDate.set(key, countsByDate.get(key) + 1);
    }
  }

  return {
    counts: {
      activeCompanies,
      liveOpenings,
      totalApplications,
      scheduledInterviews: scheduledInterviewsCount,
    },
    applicationVolume: Array.from(countsByDate.entries()).map(([date, count]) => ({
      date,
      count,
    })),
    upcomingInterviews: upcomingInterviews.map((item) => ({
      id: item.id,
      applicationId: item.applicationId,
      roundNumber: item.roundNumber,
      title: item.title,
      scheduledAt: item.scheduledAt,
      mode: item.mode,
      status: item.status,
      studentName: item.application?.student?.fullName ?? "Applicant",
      openingTitle: item.application?.opening?.title ?? "",
      companyName: item.application?.opening?.company?.name ?? "",
    })),
    recentApplications: await Promise.all(
      recentApplications.map((app) => toAdminApplicationDto(app, role, { includeDetails: false }))
    ),
  };
}
