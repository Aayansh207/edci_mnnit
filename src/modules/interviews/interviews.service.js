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

const ADMIN_INTERVIEW_INCLUDE = {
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
  feedbacks: {
    orderBy: { createdAt: "desc" },
    include: {
      submittedByUser: { select: { id: true, email: true, role: true } },
    },
  },
};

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
      include: ADMIN_INTERVIEW_INCLUDE,
      orderBy: [{ scheduledAt: "asc" }],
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
 * Retrieves a single interview for authorized staff (feedback stripped for HR).
 */
export async function getAdminInterviewById({ interviewId, role }) {
  const interview = await prisma.interview.findUnique({
    where: { id: interviewId },
    include: ADMIN_INTERVIEW_INCLUDE,
  });

  if (!interview) {
    throw new NotFoundError("Interview not found");
  }

  return toAdminInterviewDto(interview, role);
}

/**
 * Schedules a new interview round for an eligible/shortlisted application.
 */
export async function createInterview({ user, payload }) {
  if (payload.scheduledAt <= new Date()) {
    throw new ValidationError("Interview scheduled time must be in the future", [
      { path: "scheduledAt", message: "Choose a future date and time" },
    ]);
  }

  const application = await prisma.application.findUnique({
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
      `Cannot schedule an interview when application status is ${application.status}`
    );
  }

  const nextRound =
    payload.roundNumber ??
    (application.interviews.length > 0
      ? Math.max(...application.interviews.map((item) => item.roundNumber)) + 1
      : 1);

  const createdInterview = await prisma.$transaction(async (tx) => {
    const interview = await tx.interview.create({
      data: {
        applicationId: application.id,
        roundNumber: nextRound,
        title: payload.title,
        scheduledAt: payload.scheduledAt,
        endAt: payload.endAt ?? null,
        mode: payload.mode,
        venue: payload.mode === "OFFLINE" ? payload.venue : payload.venue ?? null,
        meetingLink: payload.mode === "ONLINE" ? payload.meetingLink : null,
        instructions: payload.instructions ?? null,
        status: "SCHEDULED",
        createdBy: user.id,
      },
      include: ADMIN_INTERVIEW_INCLUDE,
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
        mode: interview.mode,
        status: interview.status,
      },
    });

    return interview;
  });

  if (application.student?.userId) {
    await sendNotification({
      userId: application.student.userId,
      title: `Interview Scheduled: ${createdInterview.title}`,
      message: `Your interview for ${application.opening?.title || "the role"} at ${application.opening?.company?.name || "the company"} is scheduled for ${createdInterview.scheduledAt.toISOString()}.`,
      type: "INTERVIEW_SCHEDULED",
      entityType: "Interview",
      entityId: createdInterview.id,
    });
  }

  return toAdminInterviewDto(createdInterview, user.role);
}

/**
 * Updates, reschedules, completes, or cancels an existing interview.
 */
export async function updateInterview({ interviewId, user, payload }) {
  const existing = await prisma.interview.findUnique({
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

  const nextMode = payload.mode ?? existing.mode;
  const nextScheduledAt = payload.scheduledAt ?? existing.scheduledAt;
  const nextEndAt = payload.endAt !== undefined ? payload.endAt : existing.endAt;
  const nextVenue = payload.venue !== undefined ? payload.venue : existing.venue;
  const nextMeetingLink =
    payload.meetingLink !== undefined ? payload.meetingLink : existing.meetingLink;

  if (nextEndAt && nextEndAt <= nextScheduledAt) {
    throw new ValidationError("End time must be after scheduled start time", [
      { path: "endAt", message: "End time must be after scheduled start time" },
    ]);
  }

  let targetStatus = payload.status;
  const scheduleChanged =
    (payload.scheduledAt && payload.scheduledAt.getTime() !== existing.scheduledAt.getTime()) ||
    (payload.endAt !== undefined &&
      (payload.endAt?.getTime() ?? null) !== (existing.endAt?.getTime() ?? null)) ||
    (payload.mode && payload.mode !== existing.mode) ||
    (payload.venue !== undefined && payload.venue !== existing.venue) ||
    (payload.meetingLink !== undefined && payload.meetingLink !== existing.meetingLink);

  if (!targetStatus) {
    targetStatus = scheduleChanged ? "RESCHEDULED" : existing.status;
  } else if (targetStatus !== existing.status && !canTransitionInterviewStatus(existing.status, targetStatus)) {
    throw new ConflictError(
      `Invalid interview status transition from ${existing.status} to ${targetStatus}`
    );
  }

  if (targetStatus === "RESCHEDULED" || targetStatus === "SCHEDULED") {
    if (nextScheduledAt <= new Date()) {
      throw new ValidationError("Scheduled interview time must be in the future", [
        { path: "scheduledAt", message: "Choose a future date and time" },
      ]);
    }
    if (nextMode === "ONLINE" && (!nextMeetingLink || !nextMeetingLink.startsWith("https://"))) {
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

  const updatedInterview = await prisma.$transaction(async (tx) => {
    const interview = await tx.interview.update({
      where: { id: interviewId },
      data: {
        ...(payload.roundNumber !== undefined ? { roundNumber: payload.roundNumber } : {}),
        ...(payload.title !== undefined ? { title: payload.title } : {}),
        ...(payload.scheduledAt !== undefined ? { scheduledAt: payload.scheduledAt } : {}),
        ...(payload.endAt !== undefined ? { endAt: payload.endAt } : {}),
        ...(payload.mode !== undefined ? { mode: payload.mode } : {}),
        ...(payload.venue !== undefined ? { venue: payload.venue } : {}),
        ...(payload.meetingLink !== undefined ? { meetingLink: payload.meetingLink } : {}),
        ...(payload.instructions !== undefined ? { instructions: payload.instructions } : {}),
        status: targetStatus,
      },
      include: ADMIN_INTERVIEW_INCLUDE,
    });

    if (
      targetStatus === "COMPLETED" &&
      existing.application?.status === "INTERVIEW_SCHEDULED"
    ) {
      const remainingActive = await tx.interview.count({
        where: {
          applicationId: existing.applicationId,
          id: { not: interviewId },
          status: { in: ["SCHEDULED", "RESCHEDULED"] },
        },
      });

      if (remainingActive === 0) {
        await tx.application.update({
          where: { id: existing.applicationId },
          data: { status: "INTERVIEW_COMPLETED" },
        });
        await tx.applicationStatusHistory.create({
          data: {
            applicationId: existing.applicationId,
            oldStatus: "INTERVIEW_SCHEDULED",
            newStatus: "INTERVIEW_COMPLETED",
            changedBy: user.id,
            remarks: `Completed ${interview.title}`,
          },
        });
      }
    }

    await recordAuditLog({
      tx,
      actorId: user.id,
      action: `INTERVIEW_${targetStatus}`,
      entityType: "Interview",
      entityId: interview.id,
      oldValues: {
        status: existing.status,
        scheduledAt: existing.scheduledAt,
        mode: existing.mode,
        venue: existing.venue,
        meetingLink: existing.meetingLink,
      },
      newValues: {
        status: interview.status,
        scheduledAt: interview.scheduledAt,
        mode: interview.mode,
        venue: interview.venue,
        meetingLink: interview.meetingLink,
      },
    });

    return interview;
  });

  if (existing.application?.student?.userId) {
    /** @type {import("@/generated/prisma/enums").NotificationType} */
    let type = "SYSTEM";
    let title = `Interview Updated: ${updatedInterview.title}`;
    let message = `Your interview details for ${existing.application.opening?.title || "the role"} were updated.`;

    if (targetStatus === "CANCELLED") {
      type = "INTERVIEW_CANCELLED";
      title = `Interview Cancelled: ${updatedInterview.title}`;
      message = `Your interview for ${existing.application.opening?.title || "the role"} at ${existing.application.opening?.company?.name || "the company"} has been cancelled.`;
    } else if (targetStatus === "RESCHEDULED") {
      type = "INTERVIEW_RESCHEDULED";
      title = `Interview Rescheduled: ${updatedInterview.title}`;
      message = `Your interview for ${existing.application.opening?.title || "the role"} has been rescheduled to ${updatedInterview.scheduledAt.toISOString()}.`;
    } else if (targetStatus === "COMPLETED") {
      type = "SYSTEM";
      title = `Interview Completed: ${updatedInterview.title}`;
      message = `Your interview round ${updatedInterview.title} has been marked completed.`;
    }

    await sendNotification({
      userId: existing.application.student.userId,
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

  const interview = await prisma.interview.findUnique({
    where: { id: interviewId },
    select: { id: true, status: true },
  });

  if (!interview) {
    throw new NotFoundError("Interview not found");
  }

  if (interview.status === "CANCELLED") {
    throw new ConflictError("Cannot record feedback for a cancelled interview");
  }

  const feedbackRecord = await prisma.$transaction(async (tx) => {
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
  const { page = 1, pageSize = 10, status } = query;
  const where = {
    application: { studentId },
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
      orderBy: [{ scheduledAt: "asc" }],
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
