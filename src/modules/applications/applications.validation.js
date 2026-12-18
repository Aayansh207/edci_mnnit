import { z } from "zod";
import {
  APPLICATION_STATUS_VALUES,
  BULK_ACTIONS,
  ELIGIBILITY_STATUS_VALUES,
  VERIFICATION_OUTCOMES,
} from "./applications.constants.js";

const optionalRemarks = z.preprocess(
  (val) => (typeof val === "string" && val.trim() === "" ? null : val),
  z.string().trim().max(2000).nullable().optional()
);

export const applyToOpeningSchema = z.object({
  resumeId: z.string().uuid("Resume ID must be a valid UUID"),
});

export const withdrawApplicationSchema = z
  .object({
    remarks: optionalRemarks,
  })
  .optional()
  .default({});

export const listStudentApplicationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(APPLICATION_STATUS_VALUES).optional(),
});

export const listAdminApplicationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(120).optional(),
  companyId: z.string().uuid().optional(),
  openingId: z.string().uuid().optional(),
  branchId: z.string().uuid().optional(),
  batchYear: z.preprocess(
    (val) => (val === "" || val === undefined ? undefined : val),
    z.coerce.number().int().min(2000).max(2040).optional()
  ),
  status: z.enum(APPLICATION_STATUS_VALUES).optional(),
  eligibilityStatus: z.enum(ELIGIBILITY_STATUS_VALUES).optional(),
  submittedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "submittedDate must be YYYY-MM-DD")
    .optional(),
  submittedFrom: z.string().optional(),
  submittedTo: z.string().optional(),
});

export const updateApplicationStatusSchema = z.object({
  status: z.enum(APPLICATION_STATUS_VALUES),
  remarks: optionalRemarks,
});

export const verifyApplicationSchema = z.object({
  outcome: z.enum(VERIFICATION_OUTCOMES),
  remarks: optionalRemarks,
});

export const bulkApplicationActionSchema = z.object({
  applicationIds: z
    .array(z.string().uuid("Each applicationId must be a valid UUID"))
    .min(1, "Select at least one application")
    .max(100, "Bulk actions are limited to 100 applications per request"),
  action: z.enum(Object.keys(BULK_ACTIONS)),
  remarks: optionalRemarks,
});

export const eligibilityOverrideSchema = z.object({
  eligibilityStatus: z.enum(["ELIGIBLE", "INELIGIBLE", "NEEDS_REVIEW"]),
  reason: z
    .string()
    .trim()
    .min(3, "Override reason must be at least 3 characters")
    .max(2000),
});
