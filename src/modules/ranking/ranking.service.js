import { prisma } from "../../lib/prisma.js";
import { AppError, NotFoundError, ValidationError } from "../../lib/errors.js";
import { getObject } from "../../lib/storage.js";
import { APPLICATION_STATUS_VALUES } from "../applications/applications.constants.js";
import { buildJobDescriptionText, mergeRankedCandidates } from "./ranking.helpers.js";
import { DEFAULT_EXCLUDED_RANKING_STATUSES } from "./ranking.validation.js";

const MAX_APPLICATIONS_PER_RANK = 200;
const ML_REQUEST_TIMEOUT_MS = 120_000;

export function resolveMlEngineUrl() {
  const configured = process.env.ML_ENGINE_URL?.trim();
  const base =
    configured || (process.env.NODE_ENV === "development" ? "http://127.0.0.1:8000" : "");

  if (!base) {
    throw new AppError(
      "AI ranking service (ML_ENGINE_URL) is not configured",
      503,
      "ML_ENGINE_UNAVAILABLE"
    );
  }

  let parsed;
  try {
    parsed = new URL(base);
  } catch {
    throw new AppError("Invalid ML_ENGINE_URL configuration", 503, "ML_ENGINE_UNAVAILABLE");
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new AppError("Invalid ML_ENGINE_URL protocol", 503, "ML_ENGINE_UNAVAILABLE");
  }

  return parsed.toString().replace(/\/+$/, "");
}

/**
 * Ranks non-withdrawn applications for a specific Opening by reading private resume
 * PDFs server-side and calling the internal FastAPI ML ranking engine (`POST /rank`).
 *
 * @param {{
 *   openingId: string,
 *   userRole?: string,
 *   options: {
 *     topK: number,
 *     eligibleOnly?: boolean,
 *     includeStatuses?: string[],
 *     backend?: string,
 *   },
 * }} params
 */
export async function rankOpeningApplications({ openingId, userRole = "ADMIN", options }) {
  const opening = await prisma.opening.findUnique({
    where: { id: openingId },
    include: {
      company: { select: { id: true, name: true } },
    },
  });

  if (!opening) {
    throw new NotFoundError("Opening not found");
  }

  const jdText = buildJobDescriptionText(opening);
  if (jdText.length < 10) {
    throw new ValidationError("Opening description is too short to run AI ranking");
  }

  const allowedStatuses = options.includeStatuses?.length
    ? options.includeStatuses
    : APPLICATION_STATUS_VALUES.filter(
        (status) => !DEFAULT_EXCLUDED_RANKING_STATUSES.includes(status)
      );

  const applications = await prisma.application.findMany({
    where: {
      openingId,
      status: { in: /** @type {any[]} */ (allowedStatuses) },
      ...(options.eligibleOnly ? { eligibilityStatus: "ELIGIBLE" } : {}),
    },
    include: {
      student: {
        select: {
          id: true,
          fullName: true,
          enrollmentNumber: true,
          batchYear: true,
          branch: { select: { id: true, code: true, name: true } },
        },
      },
      resume: {
        select: {
          id: true,
          title: true,
          file: {
            select: {
              id: true,
              storageKey: true,
              originalName: true,
              mimeType: true,
              sizeBytes: true,
            },
          },
        },
      },
      interviews: { select: { status: true } },
    },
    orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
    take: MAX_APPLICATIONS_PER_RANK,
  });

  const openingSummary = {
    id: opening.id,
    title: opening.title,
    companyName: opening.company?.name ?? null,
    status: opening.status,
  };

  if (applications.length === 0) {
    return {
      opening: openingSummary,
      parsedJd: null,
      totalApplicants: 0,
      evaluatedCount: 0,
      skippedCount: 0,
      skippedResumes: [],
      topK: options.topK,
      backend: options.backend ?? "hybrid",
      rankedCandidates: [],
    };
  }

  const engineUrl = resolveMlEngineUrl();
  const formData = new FormData();
  formData.append("jd_text", jdText);
  formData.append("top_k", String(options.topK));
  formData.append("backend", options.backend ?? "hybrid");
  formData.append("use_sample_resumes", "false");

  const applicationsById = new Map();
  const skippedResumes = [];
  let attachedCount = 0;

  for (const app of applications) {
    applicationsById.set(app.id, app);
    const file = app.resume?.file;
    if (!file?.storageKey) {
      skippedResumes.push({
        applicationId: app.id,
        studentName: app.student?.fullName ?? "Applicant",
        reason: "No stored resume file",
      });
      continue;
    }

    try {
      const pdfBytes = await getObject(
        file.storageKey,
        file.mimeType,
        Number(file.sizeBytes)
      );
      const blob = new Blob([new Uint8Array(pdfBytes)], {
        type: file.mimeType || "application/pdf",
      });
      formData.append("resumes", blob, `${app.id}.pdf`);
      attachedCount += 1;
    } catch {
      skippedResumes.push({
        applicationId: app.id,
        studentName: app.student?.fullName ?? "Applicant",
        reason: "Resume file unavailable in private storage",
      });
    }
  }

  if (attachedCount === 0) {
    throw new AppError(
      "None of the selected applications have readable resume PDFs available",
      503,
      "STORAGE_UNAVAILABLE"
    );
  }

  let response;
  try {
    response = await fetch(`${engineUrl}/rank`, {
      method: "POST",
      body: formData,
      cache: "no-store",
      signal: AbortSignal.timeout(ML_REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new AppError(
      "AI ranking service is unreachable. Ensure the ml-engine service is running.",
      503,
      "ML_ENGINE_UNAVAILABLE"
    );
  }

  const mlBody = await response.json().catch(() => null);
  if (!response.ok || !mlBody || !Array.isArray(mlBody.ranked_candidates)) {
    const detail =
      typeof mlBody?.detail === "string" ? mlBody.detail : "AI ranking engine returned an error";
    throw new AppError(
      detail,
      response.status >= 400 && response.status < 500 ? 422 : 502,
      "ML_ENGINE_ERROR"
    );
  }

  return {
    opening: openingSummary,
    parsedJd: mlBody.parsed_jd ?? null,
    totalApplicants: applications.length,
    evaluatedCount: attachedCount,
    skippedCount: skippedResumes.length,
    skippedResumes,
    topK: options.topK,
    backend: mlBody.backend ?? options.backend ?? "hybrid",
    blendWeights: mlBody.blend_weights ?? null,
    rankedCandidates: mergeRankedCandidates(mlBody.ranked_candidates, applicationsById, userRole),
  };
}
