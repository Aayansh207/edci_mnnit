import { prisma } from "@/lib/prisma";
import { NotFoundError } from "@/lib/errors";
import { evaluateEligibility } from "./eligibility.evaluator";

/**
 * Evaluates an authenticated student's eligibility against a published opening
 * belonging to an active company.
 */
export async function checkStudentOpeningEligibility(studentId, openingId) {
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
    ...evaluation,
  };
}
