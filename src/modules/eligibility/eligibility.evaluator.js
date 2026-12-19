import { ELIGIBILITY_STATUS } from "../../constants/roles.js";

const QUALIFICATION_PRIORITY = ["PG", "UG", "DIPLOMA", "CLASS_12", "CLASS_10", "OTHER"];

/**
 * Selects the primary academic record used for placement eligibility checks
 * (prefers current higher-education degree over school records).
 */
export function selectPrimaryAcademicRecord(academics = []) {
  if (!Array.isArray(academics) || academics.length === 0) {
    return null;
  }

  for (const qualification of QUALIFICATION_PRIORITY) {
    const matches = academics.filter((item) => item.qualification === qualification);
    if (matches.length > 0) {
      return [...matches].sort((a, b) => (b.passingYear ?? 0) - (a.passingYear ?? 0))[0];
    }
  }

  return academics[0];
}

function normalizeBranchIds(eligibleBranches = []) {
  return eligibleBranches
    .map((entry) => (typeof entry === "string" ? entry : entry.branchId ?? entry.id))
    .filter(Boolean);
}

/**
 * Deterministic, rule-based eligibility evaluator (SRS v2.0 §5.8).
 * Compares CGPA_10 values directly; sends PERCENT_100 or unclassified records
 * to NEEDS_REVIEW when minCgpa is configured so raw percentages never bypass
 * CGPA thresholds.
 */
export function evaluateEligibility({ studentProfile, academics = [], opening }) {
  const ineligibleReasons = [];
  const needsReviewReasons = [];

  const eligibleBranchIds = normalizeBranchIds(opening.eligibleBranches);
  const eligibleBatchYears = Array.isArray(opening.eligibleBatchYears)
    ? opening.eligibleBatchYears
    : [];

  // 1. Branch check
  if (eligibleBranchIds.length > 0) {
    if (!studentProfile?.branchId) {
      needsReviewReasons.push("Student branch information missing");
    } else if (!eligibleBranchIds.includes(studentProfile.branchId)) {
      ineligibleReasons.push("Branch not included in eligible branches");
    }
  }

  // 2. Batch year check
  if (eligibleBatchYears.length > 0) {
    if (studentProfile?.batchYear == null) {
      needsReviewReasons.push("Graduation batch information missing");
    } else if (!eligibleBatchYears.includes(studentProfile.batchYear)) {
      ineligibleReasons.push("Graduation batch not eligible");
    }
  }

  // 3. Semester bounds check
  if (opening.minSemester != null || opening.maxSemester != null) {
    if (studentProfile?.currentSemester == null) {
      needsReviewReasons.push("Current semester information missing");
    } else {
      if (opening.minSemester != null && studentProfile.currentSemester < opening.minSemester) {
        ineligibleReasons.push(`Minimum semester requirement (${opening.minSemester}) not satisfied`);
      }
      if (opening.maxSemester != null && studentProfile.currentSemester > opening.maxSemester) {
        ineligibleReasons.push(`Maximum semester limit (${opening.maxSemester}) exceeded`);
      }
    }
  }

  // 4. Academic CGPA & Backlogs check
  const primaryAcademic = selectPrimaryAcademicRecord(academics);
  const requiresAcademicCheck = opening.minCgpa != null || opening.maxBacklogs != null;

  if (requiresAcademicCheck && !primaryAcademic) {
    needsReviewReasons.push("Academic information missing");
  } else if (primaryAcademic) {
    if (opening.minCgpa != null) {
      if (primaryAcademic.percentageOrCgpa == null) {
        needsReviewReasons.push("CGPA/percentage information missing");
      } else if (primaryAcademic.gradeScale !== "CGPA_10") {
        needsReviewReasons.push(
          "Academic grading scale is missing or uses PERCENT_100 without an approved conversion policy"
        );
      } else if (Number(primaryAcademic.percentageOrCgpa) < Number(opening.minCgpa)) {
        ineligibleReasons.push("Minimum CPI/CGPA requirement not satisfied");
      }
    }

    if (opening.maxBacklogs != null) {
      if (primaryAcademic.backlogs == null) {
        needsReviewReasons.push("Backlog information missing");
      } else if (Number(primaryAcademic.backlogs) > Number(opening.maxBacklogs)) {
        ineligibleReasons.push("Backlog limit exceeded");
      }
    }
  }

  // Definitive disqualifiers always take precedence over NEEDS_REVIEW
  let status = ELIGIBILITY_STATUS.ELIGIBLE;
  if (ineligibleReasons.length > 0) {
    status = ELIGIBILITY_STATUS.INELIGIBLE;
  } else if (needsReviewReasons.length > 0) {
    status = ELIGIBILITY_STATUS.NEEDS_REVIEW;
  }

  const reasons = [...ineligibleReasons, ...needsReviewReasons];

  const rawScore =
    primaryAcademic?.percentageOrCgpa != null
      ? Number(primaryAcademic.percentageOrCgpa)
      : null;

  const snapshot = {
    evaluatedAt: new Date().toISOString(),
    criteria: {
      minCgpa: opening.minCgpa != null ? Number(opening.minCgpa) : null,
      maxBacklogs: opening.maxBacklogs ?? null,
      eligibleBatchYears,
      minSemester: opening.minSemester ?? null,
      maxSemester: opening.maxSemester ?? null,
      eligibleBranchIds,
    },
    student: {
      academicRecordId: primaryAcademic?.id ?? null,
      branchId: studentProfile?.branchId ?? null,
      batchYear: studentProfile?.batchYear ?? null,
      currentSemester: studentProfile?.currentSemester ?? null,
      gradeScale: primaryAcademic?.gradeScale ?? null,
      rawScore,
      appliedConversionPolicy: null,
      percentageOrCgpa: rawScore,
      backlogs: primaryAcademic?.backlogs ?? null,
      academicVerificationStatus: primaryAcademic?.verificationStatus ?? null,
    },
  };

  return { status, reasons, snapshot };
}
