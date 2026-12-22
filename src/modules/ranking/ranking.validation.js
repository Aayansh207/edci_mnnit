import { z } from "zod";
import { APPLICATION_STATUS_VALUES } from "../applications/applications.constants.js";

export const RANKING_NER_BACKENDS = ["hybrid", "gliner", "bert"];

export const DEFAULT_EXCLUDED_RANKING_STATUSES = [
  "WITHDRAWN",
  "REJECTED",
  "NOT_SELECTED",
];

export const rankOpeningApplicationsSchema = z
  .object({
    topK: z.coerce.number().int().min(1).max(100).default(10),
    eligibleOnly: z.boolean().optional().default(false),
    includeStatuses: z.array(z.enum(APPLICATION_STATUS_VALUES)).max(15).optional(),
    backend: z.enum(RANKING_NER_BACKENDS).default("hybrid"),
  })
  .strict()
  .optional()
  .default({
    topK: 10,
    eligibleOnly: false,
    backend: "hybrid",
  });
