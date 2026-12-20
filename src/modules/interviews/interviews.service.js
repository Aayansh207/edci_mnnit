import { prisma } from "@/lib/prisma";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import { buildPage } from "@/lib/pagination";
import { recordAuditLog } from "@/modules/audit";
import { sendNotification } from "@/modules/notifications";
import {
  canManageInterviewFeedback,
  canTransitionInterviewStatus,
  isHttpsMeetingLink,
  SCHEDULABLE_APPLICATION_STATUSES,
} from "./interviews.constants";

function toAdminInterviewDto(interview, role) {
  const includeFeedback = canManageInterviewFeedback(role);
  return {
    id: interview.id,
    applicationId: interview.applicationId,
    roundNumber: interview.roundNumber,
    title: interview.title,
    scheduledAt: interview.scheduledAt,
    endAt: interview.endAt,
    mode: interview.mode,
    venue: interview.venue,
    meetingLink: interview.meetingLink,
    instructions: interview.instructions,
    status: interview.status,
    createdBy: interview.createdBy,
    createdAt: interview.createdAt,
    updatedAt: interview.updatedAt,
    application: interview.application
      ? {
          id: interview.application.id,
          status: interview.application.status,
          student: interview.application.student
            ? {
                id: interview.application.student.id,
                fullName: interview.application.student.fullName,
                enrollmentNumber: interview.application.student.enrollmentNumber,
                email: interview.application.student.user?.email ?? null,
              }
            : null,
          opening: interview.application.opening
            ? {
                id: interview.application.opening.id,
                title: interview.application.opening.title,
                company: interview.application.opening.company
                  ? {
                      id: interview.application.opening.company.id,
                      name: interview.application.opening.company.name,
                    }
                  : null,
              }
            : null,
        }
      : null,
    ...(includeFeedback && Array.isArray(interview.feedbacks)
      ? {
          feedbacks: interview.feedbacks.map((item) => ({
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
  };
}

/**
 * Student-safe interview DTO. Never includes internal interview feedback or admin fields.
 */
function toStudentInterviewDto(interview) {
  return {
    id: interview.id,
    applicationId: interview.applicationId,
    roundNumber: interview.roundNumber,
    title: interview.title,
    scheduledAt: interview.scheduledAt,
    endAt: interview.endAt,
    mode: interview.mode,
    venue: interview.venue,
    meetingLink: interview.meetingLink,
    instructions: interview.instructions,
    status: interview.status,
    application: interview.application
      ? {
          id: interview.application.id,
          status: interview.application.status,
          opening: interview.application.opening
            ? {
                id: interview.application.opening.id,
                title: interview.application.opening.title,
                company: interview.application.opening.company
                  ? {
                      id: interview.application.opening.company.id,
                      name: interview.application.opening.company.name,
                    }
                  : null,
              }
            : null,
        }
      : null,
  };
}

function buildAdminInterviewInclude(role) {
  return {
    application: {
      include: {
        student: {
          select: {
            id: true,
            userId: true,
            fullName: true,
            enrollmentNumber: true,
            user: { select: { email: true } },
          },
        },
        opening: {
          select: {
            id: true,
            title: true,
            company: { select: { id: true, name: true } },
          },
        },
      },
    },
    ...(canManageInterviewFeedback(role)
      ? {
          feedbacks: {
            orderBy: { createdAt: "desc" },
            include: {
              submittedByUser: { select: { id: true, email: true, role: true } },
            },
          },
        }
      : {}),
  };
}

/**
 * Lists interviews for authorized staff with pagination and filters.
 */
export async function listAdminInterviews({ role, query }) {
  const { page = 1, pageSize = 10, status, applicationId, openingId, search } = query;

  const where = {
    ...(status ? { status } : {}),
    ...(applicationId ? { applicationId } : {}),
    ...(openingId ? { application: { openingId } } : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: "insensitive" } },
            { application: { student: { fullName: { contains: search, mode: "insensitive" } } } },
            { application: { opening: { title: { contains: search, mode: "insensitive" } } } },
          ],
        }
      : {}),
  };

  const [total, interviews] = await Promise.all([
    prisma.interview.count({ where }),
    prisma.interview.findMany({
      where,
      include: buildAdminInterviewInclude(role),
      orderBy: [{ scheduledAt: "asc" }, { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return buildPage({
    items: interviews.map((item) => toAdminInterviewDto(item, role)),
    total,
    page,
    pageSize,
  });
}

/**
 * Retrieves a single interview for authorized staff (feedback omitted for HR).
 */
export async function getAdminInterviewById({ interviewId, role }) {
  const interview = await prisma.interview.findUnique({
    where: { id: interviewId },
    include: buildAdminInterviewInclude(role),
  });

  if (!interview) {
    throw new NotFoundError("Interview not found");
  }

  return toAdminInterviewDto(interview, role);
}

/**
 * Schedules a new interview round for a SHORTLISTED / active-interview application.
 * Locks the parent application row inside a single transaction to serialize round
 * assignment, prevent duplicate round numbers, and keep statuses synchronized.
 */
export async function createInterview({ user, payload }) {
  if (payload.scheduledAt <= new Date()) {
    throw new ValidationError("Interview scheduled time must be in the future", [
      { path: "scheduledAt", message: "Choose a future date and time" },
    ]);
  }

  if (payload.endAt && payload.endAt <= payload.scheduledAt) {
    throw new ValidationError("End time must be after scheduled start time", [
      { path: "endAt", message: "End time must be after scheduled start time" },
    ]);
  }

  if (payload.mode === "ONLINE" && !isHttpsMeetingLink(payload.meetingLink)) {
    throw new ValidationError("Online interviews require an HTTPS meeting link", [
      { path: "meetingLink", message: "Enter a valid HTTPS meeting link" },
    ]);
  }

  if (payload.mode === "OFFLINE" && !payload.venue) {
    throw new ValidationError("Offline interviews require a venue", [
      { path: "venue", message: "Enter an interview venue" },
    ]);
  }

  const { createdInterview, studentUserId, openingTitle, companyName } = await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM applications WHERE id = ${payload.applicationId}::uuid FOR UPDATE`;

      const application = await tx.application.findUnique({
        where: { id: payload.applicationId },
        include: {
          student: { select: { id: true, userId: true, fullName: true } },
          opening: { include: { company: { select: { name: true } } } },
          interviews: { select: { roundNumber: true } },
        },
      });

      if (!application) {
        throw new NotFoundError("Application not found");
      }

      if (!SCHEDULABLE_APPLICATION_STATUSES.includes(application.status)) {
        throw new ConflictError(
          `Cannot schedule an interview when application status is ${application.status}. Shortlist the application first.`
        );
      }

      const existingRoundNumbers = new Set(application.interviews.map((item) => item.roundNumber));
      const nextRound =
        payload.roundNumber ??
        (application.interviews.length > 0
          ? Math.max(...application.interviews.map((item) => item.roundNumber)) + 1
          : 1);

      if (existingRoundNumbers.has(nextRound)) {
        throw new ConflictError(
          `Interview round ${nextRound} already exists for this application`
        );
      }

      const interview = await tx.interview.create({
        data: {
          applicationId: application.id,
          roundNumber: nextRound,
          title: payload.title,
          scheduledAt: payload.scheduledAt,
          endAt: payload.endAt ?? null,
          mode: payload.mode,
          venue: payload.mode === "OFFLINE" ? payload.venue : null,
          meetingLink: payload.mode === "ONLINE" ? payload.meetingLink : null,
          instructions: payload.instructions ?? null,
          status: "SCHEDULED",
          createdBy: user.id,
        },
        include: buildAdminInterviewInclude(user.role),
      });

      if (application.status !== "INTERVIEW_SCHEDULED") {
        await tx.application.update({
          where: { id: application.id },
          data: { status: "INTERVIEW_SCHEDULED" },
        });

        await tx.applicationStatusHistory.create({
          data: {
            applicationId: application.id,
            oldStatus: application.status,
            newStatus: "INTERVIEW_SCHEDULED",
            changedBy: user.id,
            remarks: `Scheduled Round ${nextRound}: ${payload.title}`,
          },
        });

        await recordAuditLog({
          tx,
          actorId: user.id,
          action: "APPLICATION_INTERVIEW_SCHEDULED",
          entityType: "Application",
          entityId: application.id,
          oldValues: { status: application.status },
          newValues: { status: "INTERVIEW_SCHEDULED" },
          metadata: { interviewId: interview.id, roundNumber: nextRound },
        });
      }

      await recordAuditLog({
        tx,
        actorId: user.id,
        action: "INTERVIEW_SCHEDULED",
        entityType: "Interview",
        entityId: interview.id,
        newValues: {
          applicationId: application.id,
          roundNumber: nextRound,
          title: interview.title,
          scheduledAt: interview.scheduledAt,
          endAt: interview.endAt,
          mode: interview.mode,
          venue: interview.venue,
          meetingLink: interview.meetingLink,
          status: interview.status,
        },
      });

      return {
        createdInterview: interview,
        studentUserId: application.student?.userId ?? null,
        openingTitle: application.opening?.title || "the role",
        companyName: application.opening?.company?.name || "the company",
      };
    }
  );

  if (studentUserId) {
    await sendNotification({
      userId: studentUserId,
      title: `Interview Scheduled: ${createdInterview.title}`,
      message: `Your interview for ${openingTitle} at ${companyName} is scheduled for ${createdInterview.scheduledAt.toISOString()}.`,
      type: "INTERVIEW_SCHEDULED",
      entityType: "Interview",
      entityId: createdInterview.id,
    });
  }

  return toAdminInterviewDto(createdInterview, user.role);
}

/**
 * Updates, reschedules, completes, or cancels an existing interview atomically.
 * Locks the parent application row so concurrent round updates, cancellations,
 * completions, and student withdrawals stay strictly synchronized.
 */
export async function updateInterview({ interviewId, user, payload }) {
  const preRead = await prisma.interview.findUnique({
    where: { id: interviewId },
    select: { id: true, applicationId: true },
  });

  if (!preRead) {
    throw new NotFoundError("Interview not found");
  }

  const { updatedInterview, targetStatus, studentUserId, openingTitle, companyName } =
    await prisma.$transaction(async (tx) => {
      // Serialize all interview & parent application state changes per application
      await tx.$queryRaw`SELECT id FROM applications WHERE id = ${preRead.applicationId}::uuid FOR UPDATE`;

      const existing = await tx.interview.findUnique({
        where: { id: interviewId },
        include: {
          application: {
            include: {
              student: { select: { id: true, userId: true, fullName: true } },
              opening: { include: { company: { select: { name: true } } } },
            },
          },
        },
      });

      if (!existing) {
        throw new NotFoundError("Interview not found");
      }

      if (existing.status === "COMPLETED" || existing.status === "CANCELLED") {
        throw new ConflictError(`Cannot modify an interview that is already ${existing.status}`);
      }

      if (payload.roundNumber !== undefined && payload.roundNumber !== existing.roundNumber) {
        const duplicateRound = await tx.interview.findFirst({
          where: {
            applicationId: existing.applicationId,
            roundNumber: payload.roundNumber,
            id: { not: interviewId },
          },
          select: { id: true },
        });
        if (duplicateRound) {
          throw new ConflictError(
            `Interview round ${payload.roundNumber} already exists for this application`
          );
        }
      }

      const nextMode = payload.mode ?? existing.mode;
      const nextScheduledAt = payload.scheduledAt ?? existing.scheduledAt;
      const nextEndAt = payload.endAt !== undefined ? payload.endAt : existing.endAt;
      // Clear obsolete location/link when mode switches or enforce matching field
      const nextVenue =
        nextMode === "OFFLINE"
          ? payload.venue !== undefined
            ? payload.venue
            : existing.venue
          : null;
      const nextMeetingLink =
        nextMode === "ONLINE"
          ? payload.meetingLink !== undefined
            ? payload.meetingLink
            : existing.meetingLink
          : null;

      if (nextEndAt && nextEndAt <= nextScheduledAt) {
        throw new ValidationError("End time must be after scheduled start time", [
          { path: "endAt", message: "End time must be after scheduled start time" },
        ]);
      }

      let nextStatus = payload.status;
      const scheduleChanged =
        (payload.scheduledAt && payload.scheduledAt.getTime() !== existing.scheduledAt.getTime()) ||
        (payload.endAt !== undefined &&
          (payload.endAt?.getTime() ?? null) !== (existing.endAt?.getTime() ?? null)) ||
        (payload.mode && payload.mode !== existing.mode) ||
        nextVenue !== existing.venue ||
        nextMeetingLink !== existing.meetingLink;

      if (!nextStatus) {
        nextStatus = scheduleChanged ? "RESCHEDULED" : existing.status;
      } else if (
        nextStatus !== existing.status &&
        !canTransitionInterviewStatus(existing.status, nextStatus)
      ) {
        throw new ConflictError(
          `Invalid interview status transition from ${existing.status} to ${nextStatus}`
        );
      }

      if (nextStatus === "COMPLETED" || nextStatus === "CANCELLED") {
        const mutatingScheduleFields =
          payload.scheduledAt !== undefined ||
          payload.endAt !== undefined ||
          payload.mode !== undefined ||
          payload.venue !== undefined ||
          payload.meetingLink !== undefined;
        if (mutatingScheduleFields) {
          throw new ValidationError(
            `Cannot modify schedule, mode, venue, or meeting link while transitioning an interview to ${nextStatus}`,
            [
              {
                path: "status",
                message: `Submit ${nextStatus} without changing schedule or mode fields`,
              },
            ]
          );
        }
      }

      if (nextStatus === "RESCHEDULED" || nextStatus === "SCHEDULED") {
        if (nextScheduledAt <= new Date()) {
          throw new ValidationError("Scheduled interview time must be in the future", [
            { path: "scheduledAt", message: "Choose a future date and time" },
          ]);
        }
        if (nextMode === "ONLINE" && !isHttpsMeetingLink(nextMeetingLink)) {
          throw new ValidationError("Online interviews require an HTTPS meeting link", [
            { path: "meetingLink", message: "Enter a valid HTTPS meeting link" },
          ]);
        }
        if (nextMode === "OFFLINE" && !nextVenue) {
          throw new ValidationError("Offline interviews require a venue", [
            { path: "venue", message: "Enter an interview venue" },
          ]);
        }
      }

      const interview = await tx.interview.update({
        where: { id: interviewId },
        data: {
          ...(payload.roundNumber !== undefined ? { roundNumber: payload.roundNumber } : {}),
          ...(payload.title !== undefined ? { title: payload.title } : {}),
          ...(payload.scheduledAt !== undefined ? { scheduledAt: payload.scheduledAt } : {}),
          ...(payload.endAt !== undefined ? { endAt: payload.endAt } : {}),
          mode: nextMode,
          venue: nextVenue,
          meetingLink: nextMeetingLink,
          ...(payload.instructions !== undefined ? { instructions: payload.instructions } : {}),
          status: nextStatus,
        },
        include: buildAdminInterviewInclude(user.role),
      });

      // Reconcile parent application status ONLY when parent is currently INTERVIEW_SCHEDULED.
      // Never reopen a withdrawn, rejected, or terminal application.
      if (
        (nextStatus === "COMPLETED" || nextStatus === "CANCELLED") &&
        existing.application?.status === "INTERVIEW_SCHEDULED"
      ) {
        const [remainingActive, remainingCompleted] = await Promise.all([
          tx.interview.count({
            where: {
              applicationId: existing.applicationId,
              id: { not: interviewId },
              status: { in: ["SCHEDULED", "RESCHEDULED"] },
            },
          }),
          tx.interview.count({
            where: {
              applicationId: existing.applicationId,
              id: { not: interviewId },
              status: "COMPLETED",
            },
          }),
        ]);

        if (remainingActive === 0) {
          if (nextStatus === "COMPLETED" || remainingCompleted > 0) {
            await tx.application.update({
              where: { id: existing.applicationId },
              data: { status: "INTERVIEW_COMPLETED" },
            });
            const reason =
              nextStatus === "COMPLETED"
                ? `Completed ${interview.title}`
                : `Cancelled ${interview.title}; completed interview round(s) remain`;

            await tx.applicationStatusHistory.create({
              data: {
                applicationId: existing.applicationId,
                oldStatus: "INTERVIEW_SCHEDULED",
                newStatus: "INTERVIEW_COMPLETED",
                changedBy: user.id,
                remarks: reason,
              },
            });

            await recordAuditLog({
              tx,
              actorId: user.id,
              action: "APPLICATION_INTERVIEW_COMPLETED",
              entityType: "Application",
              entityId: existing.applicationId,
              oldValues: { status: "INTERVIEW_SCHEDULED" },
              newValues: { status: "INTERVIEW_COMPLETED" },
              metadata: { interviewId, reason },
            });
          } else {
            // Every round is now cancelled: restore the recorded prior stage from history.
            // Do NOT invent a fallback status for historical records lacking history.
            const priorEntry = await tx.applicationStatusHistory.findFirst({
              where: {
                applicationId: existing.applicationId,
                newStatus: "INTERVIEW_SCHEDULED",
                oldStatus: {
                  not: null,
                  notIn: ["INTERVIEW_SCHEDULED", "INTERVIEW_COMPLETED"],
                },
              },
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              select: { oldStatus: true },
            });

            if (!priorEntry?.oldStatus) {
              throw new ConflictError(
                "Cannot reconcile parent application status after cancelling the last interview because no prior pre-interview status history exists"
              );
            }

            const restoredStatus = priorEntry.oldStatus;
            const reason = `All interview rounds cancelled (${interview.title}); restored prior stage ${restoredStatus}`;

            await tx.application.update({
              where: { id: existing.applicationId },
              data: { status: restoredStatus },
            });

            await tx.applicationStatusHistory.create({
              data: {
                applicationId: existing.applicationId,
                oldStatus: "INTERVIEW_SCHEDULED",
                newStatus: restoredStatus,
                changedBy: user.id,
                remarks: reason,
              },
            });

            await recordAuditLog({
              tx,
              actorId: user.id,
              action: `APPLICATION_${restoredStatus}`,
              entityType: "Application",
              entityId: existing.applicationId,
              oldValues: { status: "INTERVIEW_SCHEDULED" },
              newValues: { status: restoredStatus },
              metadata: { interviewId, reason, reconciliation: "ALL_ROUNDS_CANCELLED" },
            });
          }
        }
      }

      await recordAuditLog({
        tx,
        actorId: user.id,
        action: `INTERVIEW_${nextStatus}`,
        entityType: "Interview",
        entityId: interview.id,
        oldValues: {
          status: existing.status,
          roundNumber: existing.roundNumber,
          scheduledAt: existing.scheduledAt,
          endAt: existing.endAt,
          mode: existing.mode,
          venue: existing.venue,
          meetingLink: existing.meetingLink,
        },
        newValues: {
          status: interview.status,
          roundNumber: interview.roundNumber,
          scheduledAt: interview.scheduledAt,
          endAt: interview.endAt,
          mode: interview.mode,
          venue: interview.venue,
          meetingLink: interview.meetingLink,
        },
      });

      return {
        updatedInterview: interview,
        targetStatus: nextStatus,
        studentUserId: existing.application?.student?.userId ?? null,
        openingTitle: existing.application?.opening?.title || "the role",
        companyName: existing.application?.opening?.company?.name || "the company",
      };
    });

  if (studentUserId) {
    /** @type {import("@/generated/prisma/enums").NotificationType} */
    let type = "SYSTEM";
    let title = `Interview Updated: ${updatedInterview.title}`;
    let message = `Your interview details for ${openingTitle} were updated.`;

    if (targetStatus === "CANCELLED") {
      type = "INTERVIEW_CANCELLED";
      title = `Interview Cancelled: ${updatedInterview.title}`;
      message = `Your interview for ${openingTitle} at ${companyName} has been cancelled.`;
    } else if (targetStatus === "RESCHEDULED") {
      type = "INTERVIEW_RESCHEDULED";
      title = `Interview Rescheduled: ${updatedInterview.title}`;
      message = `Your interview for ${openingTitle} has been rescheduled to ${updatedInterview.scheduledAt.toISOString()}.`;
    } else if (targetStatus === "COMPLETED") {
      type = "SYSTEM";
      title = `Interview Completed: ${updatedInterview.title}`;
      message = `Your interview round ${updatedInterview.title} has been marked completed.`;
    }

    await sendNotification({
      userId: studentUserId,
      title,
      message,
      type,
      entityType: "Interview",
      entityId: updatedInterview.id,
    });
  }

  return toAdminInterviewDto(updatedInterview, user.role);
}

/**
 * Records internal staff-only interview feedback (ADMIN / SUPER_ADMIN only).
 */
export async function addInterviewFeedback({ interviewId, user, payload }) {
  if (!canManageInterviewFeedback(user.role)) {
    throw new ForbiddenError("Only ADMIN or SUPER_ADMIN may submit internal interview feedback");
  }

  const preRead = await prisma.interview.findUnique({
    where: { id: interviewId },
    select: { id: true, applicationId: true },
  });

  if (!preRead) {
    throw new NotFoundError("Interview not found");
  }

  const feedbackRecord = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM applications WHERE id = ${preRead.applicationId}::uuid FOR UPDATE`;

    const interview = await tx.interview.findUnique({
      where: { id: interviewId },
      select: { id: true, status: true },
    });

    if (!interview) {
      throw new NotFoundError("Interview not found");
    }

    if (interview.status === "CANCELLED") {
      throw new ConflictError("Cannot record feedback for a cancelled interview");
    }

    const record = await tx.interviewFeedback.create({
      data: {
        interviewId,
        submittedBy: user.id,
        rating: payload.rating ?? null,
        feedback: payload.feedback,
        recommendation: payload.recommendation ?? null,
      },
      include: {
        submittedByUser: { select: { id: true, email: true, role: true } },
      },
    });

    await recordAuditLog({
      tx,
      actorId: user.id,
      action: "INTERVIEW_FEEDBACK_RECORDED",
      entityType: "InterviewFeedback",
      entityId: record.id,
      newValues: {
        interviewId,
        rating: record.rating != null ? Number(record.rating) : null,
        recommendation: record.recommendation,
      },
    });

    return record;
  });

  return {
    id: feedbackRecord.id,
    interviewId: feedbackRecord.interviewId,
    rating: feedbackRecord.rating != null ? Number(feedbackRecord.rating) : null,
    feedback: feedbackRecord.feedback,
    recommendation: feedbackRecord.recommendation,
    createdAt: feedbackRecord.createdAt,
    submittedBy: feedbackRecord.submittedByUser
      ? {
          id: feedbackRecord.submittedByUser.id,
          email: feedbackRecord.submittedByUser.email,
          role: feedbackRecord.submittedByUser.role,
        }
      : null,
  };
}

/**
 * Lists interview schedules belonging strictly to the authenticated student.
 * Internal feedback is never queried or returned.
 */
export async function listStudentInterviews({ studentId, query }) {
  const { page = 1, pageSize = 10, status, upcoming } = query;
  const now = new Date();
  const where = {
    application: { studentId },
    ...(upcoming && {
      AND: [{ status: { in: ["SCHEDULED", "RESCHEDULED"] } }],
      OR: [
        { scheduledAt: { gte: now } },
        { endAt: { gt: now } },
      ],
    }),
    ...(status ? { status } : {}),
  };

  const [total, interviews] = await Promise.all([
    prisma.interview.count({ where }),
    prisma.interview.findMany({
      where,
      select: {
        id: true,
        applicationId: true,
        roundNumber: true,
        title: true,
        scheduledAt: true,
        endAt: true,
        mode: true,
        venue: true,
        meetingLink: true,
        instructions: true,
        status: true,
        application: {
          select: {
            id: true,
            status: true,
            opening: {
              select: {
                id: true,
                title: true,
                company: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: [{ scheduledAt: "asc" }, { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return buildPage({
    items: interviews.map(toStudentInterviewDto),
    total,
    page,
    pageSize,
  });
}
