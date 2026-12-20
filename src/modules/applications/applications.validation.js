import { z } from "zod";
import { isValidCalendarDate, parseInstituteDateInput } from "../../lib/validation.js";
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

const optionalCalendarDate = z.preprocess((val) => {
  if (val === undefined || val === null) return undefined;
  if (typeof val !== "string") return val;
  const trimmed = val.trim();
  return trimmed === "" ? undefined : trimmed;
}, z
  .string()
  .refine(
    (str) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
      return Boolean(m && isValidCalendarDate(Number(m[1]), Number(m[2]), Number(m[3])));
    },
    { message: "submittedDate must be a valid YYYY-MM-DD calendar date" }
  )
  .optional());

const optionalDateBoundary = (label, { endOfDay = false } = {}) =>
  z.preprocess((val) => {
    const parsed = parseInstituteDateInput(val, { endOfDay });
    if (parsed === null) return new Date(NaN);
    return parsed;
  }, z.date({ error: `${label} must be a valid YYYY-MM-DD date or ISO-8601 datetime` }).optional());

const optionalBooleanQuery = z.preprocess((val) => {
  if (val === undefined || val === null || val === "") return undefined;
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const normalized = val.trim().toLowerCase();
    if (normalized === "true") return true;
    if (normalized === "false") return false;
  }
  return val;
}, z.boolean().optional());

export const applyToOpeningSchema = z.object({
  resumeId: z.string().uuid("Resume ID must be a valid UUID"),
});

export const withdrawApplicationSchema = z
  .object({
    remarks: optionalRemarks,
  })
  .strict()
  .optional()
  .default({});

export const listStudentApplicationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(APPLICATION_STATUS_VALUES).optional(),
});

export const listAdminApplicationsQuerySchema = z
  .object({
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
    schedulable: optionalBooleanQuery,
    eligibilityStatus: z.enum(ELIGIBILITY_STATUS_VALUES).optional(),
    submittedDate: optionalCalendarDate,
    submittedFrom: optionalDateBoundary("submittedFrom", { endOfDay: false }),
    submittedTo: optionalDateBoundary("submittedTo", { endOfDay: true }),
  })
  .superRefine((data, ctx) => {
    if (data.submittedFrom && data.submittedTo && data.submittedFrom > data.submittedTo) {
      ctx.addIssue({
        code: "custom",
        path: ["submittedTo"],
        message: "submittedTo must be on or after submittedFrom",
      });
    }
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
