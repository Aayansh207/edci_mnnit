/**
 * Pure formatting and mapping helpers shared by the ranking service and unit tests.
 */

import { getAllowedApplicationActions } from "../applications/applications.constants.js";

/**
 * Formats an Opening record (plus company info) into a clean Job Description text
 * block for the ML engine's GLiNER 2.5 JD parser.
 *
 * @param {{
 *   title: string,
 *   description: string,
 *   responsibilities?: string | null,
 *   qualifications?: string | null,
 *   employmentType?: string | null,
 *   workMode?: string | null,
 *   location?: string | null,
 *   minCgpa?: number | string | null,
 *   additionalInstructions?: string | null,
 *   company?: { name?: string | null } | null,
 * }} opening
 * @returns {string}
 */
export function buildJobDescriptionText(opening) {
  const lines = [];
  if (opening.title) lines.push(`Role: ${opening.title}`);
  if (opening.company?.name) lines.push(`Company: ${opening.company.name}`);
  if (opening.employmentType) {
    lines.push(`Employment Type: ${String(opening.employmentType).replaceAll("_", " ")}`);
  }
  if (opening.workMode) lines.push(`Work Mode: ${opening.workMode}`);
  if (opening.location) lines.push(`Location: ${opening.location}`);
  if (opening.minCgpa !== null && opening.minCgpa !== undefined && opening.minCgpa !== "") {
    lines.push(`Minimum CGPA: ${Number(opening.minCgpa)}`);
  }

  if (opening.description) {
    lines.push("", "Overview", opening.description.trim());
  }
  if (opening.responsibilities?.trim()) {
    lines.push("", "Responsibilities", opening.responsibilities.trim());
  }
  if (opening.qualifications?.trim()) {
    lines.push("", "Qualifications & Requirements", opening.qualifications.trim());
  }
  if (opening.additionalInstructions?.trim()) {
    lines.push("", "Additional Instructions", opening.additionalInstructions.trim());
  }

  return lines.join("\n").trim();
}

/**
 * Joins ML engine ranking results (`candidate_id === application.id`) back to live
 * application metadata without exposing storage keys or internal file paths.
 *
 * @param {Array<Record<string, any>>} rankedCandidates
 * @param {Map<string, Record<string, any>>} applicationsById
 * @param {string} [role]
 * @returns {Array<Record<string, any>>}
 */
export function mergeRankedCandidates(rankedCandidates, applicationsById, role = "ADMIN") {
  if (!Array.isArray(rankedCandidates)) return [];

  return rankedCandidates.map((item, idx) => {
    const applicationId = String(item.candidate_id ?? "");
    const app = applicationsById.get(applicationId);

    return {
      rank: Number.isInteger(item.rank) ? item.rank : idx + 1,
      applicationId,
      studentId: app?.studentId ?? null,
      studentName: app?.student?.fullName || item.name || "Applicant",
      enrollmentNumber: app?.student?.enrollmentNumber ?? null,
      branchCode: app?.student?.branch?.code ?? null,
      batchYear: app?.student?.batchYear ?? null,
      eligibilityStatus: app?.eligibilityStatus ?? null,
      status: app?.status ?? null,
      submittedAt: app?.submittedAt ?? null,
      resumeTitle: app?.resume?.title ?? null,
      allowedActions: app ? getAllowedApplicationActions(app, role) : [],
      finalScore: Number(item.final_score ?? 0),
      regressionScore: Number(item.regression_score ?? 0),
      lambdarankScore: Number(item.lambdarank_score ?? 0),
      matchedRequiredSkills: Array.isArray(item.matched_required_skills)
        ? item.matched_required_skills
        : [],
      missingRequiredSkills: Array.isArray(item.missing_required_skills)
        ? item.missing_required_skills
        : [],
      matchedPreferredSkills: Array.isArray(item.matched_preferred_skills)
        ? item.matched_preferred_skills
        : [],
      missingPreferredSkills: Array.isArray(item.missing_preferred_skills)
        ? item.missing_preferred_skills
        : [],
      experienceRef: item.experience_ref ?? null,
      educationRef: item.education_ref ?? null,
      designationRef: item.designation_ref ?? null,
      certificationRef: item.certification_ref ?? null,
      locationRef: item.location_ref ?? null,
      explanation: typeof item.explanation === "string" ? item.explanation : "",
    };
  });
}
