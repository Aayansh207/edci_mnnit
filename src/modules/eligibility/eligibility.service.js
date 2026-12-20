import { prisma } from "@/lib/prisma";
import { NotFoundError } from "@/lib/errors";
import { evaluateEligibility } from "./eligibility.evaluator";

/**
 * Shared Prisma `where` predicate for openings accepting student discovery
 * and applications (PUBLISHED, ACTIVE company, deadline strictly in the future).
 */
export function getAcceptingOpeningsWhere(now = new Date()) {
  return {
    status: "PUBLISHED",
    deadline: { gt: now },
    company: { status: "ACTIVE" },
  };
}

/**
 * Shared visibility & deadline predicate for published openings.
 * Rejects at exact deadline equality (`deadline <= now`).
 */
export function isOpeningAcceptingApplications(opening, now = new Date()) {
  if (!opening) return false;
  if (opening.status !== "PUBLISHED") return false;
  if (opening.company?.status !== "ACTIVE") return false;
  if (!opening.deadline) return false;

  const deadlineTime = new Date(opening.deadline).getTime();
  if (Number.isNaN(deadlineTime)) return false;

  return deadlineTime > now.getTime();
}

/**
 * Evaluates an authenticated student's eligibility against a published opening
 * belonging to an active company, and reports deadline availability.
 */
export async function checkStudentOpeningEligibility(
  studentId,
  openingId,
  { now = new Date() } = {}
) {
  const [opening, studentProfile] = await Promise.all([
    prisma.opening.findUnique({
      where: { id: openingId },
      include: {
        company: { select: { id: true, status: true } },
        eligibleBranches: { select: { branchId: true } },
      },
    }),
    prisma.studentProfile.findUnique({
      where: { id: studentId },
      include: { academics: true },
    }),
  ]);

  if (!opening || opening.status !== "PUBLISHED" || opening.company?.status !== "ACTIVE") {
    throw new NotFoundError("Published opening not found");
  }

  if (!studentProfile) {
    throw new NotFoundError("Student profile not found");
  }

  const evaluation = evaluateEligibility({
    studentProfile,
    academics: studentProfile.academics,
    opening,
  });

  return {
    openingId: opening.id,
    isAcceptingApplications: isOpeningAcceptingApplications(opening, now),
    deadline: opening.deadline,
    ...evaluation,
  };
}
