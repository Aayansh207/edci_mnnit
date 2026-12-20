import { z } from "zod";
import { parseInstituteDateInput } from "../../lib/validation.js";
import { EMPLOYMENT_TYPES, OPENING_STATUSES, WORK_MODES } from "./openings.constants.js";

const optionalTrimmedString = (max) =>
  z.preprocess(
    (val) => (typeof val === "string" && val.trim() === "" ? null : val),
    z.string().trim().max(max).nullable().optional()
  );

const optionalInt = (min, max) =>
  z.preprocess(
    (val) => (val === "" || val === undefined ? undefined : val),
    z.coerce.number().int().min(min).max(max).nullable().optional()
  );

const optionalDecimal = (min, max) =>
  z.preprocess(
    (val) => (val === "" || val === undefined ? undefined : val),
    z.coerce.number().min(min).max(max).nullable().optional()
  );

const deadlineSchema = z.preprocess((val) => {
  if (val === undefined) return undefined;
  const parsed = parseInstituteDateInput(val, { endOfDay: true });
  return parsed === null || parsed === undefined ? new Date(NaN) : parsed;
}, z.date({ error: "Deadline must be a valid date (YYYY-MM-DD, end of day IST) or ISO-8601 datetime" }));

const openingBaseSchema = z.object({
  companyId: z.string().uuid("Company ID must be a valid UUID"),
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(160),
  description: z.string().trim().min(5, "Description must be at least 5 characters").max(10000),
  responsibilities: optionalTrimmedString(10000),
  qualifications: optionalTrimmedString(10000),
  employmentType: z.enum(EMPLOYMENT_TYPES),
  workMode: z.enum(WORK_MODES),
  location: optionalTrimmedString(160),
  compensation: optionalTrimmedString(160),
  minCgpa: optionalDecimal(0, 10),
  maxBacklogs: optionalInt(0, 50),
  eligibleBatchYears: z.array(z.coerce.number().int().min(2000).max(2040)),
  eligibleBranchIds: z.array(z.string().uuid()),
  minSemester: optionalInt(1, 10),
  maxSemester: optionalInt(1, 10),
  deadline: deadlineSchema,
  vacancies: optionalInt(1, 10000),
  additionalInstructions: optionalTrimmedString(5000),
});

export const createOpeningSchema = openingBaseSchema.extend({
  eligibleBatchYears: openingBaseSchema.shape.eligibleBatchYears.default([]),
  eligibleBranchIds: openingBaseSchema.shape.eligibleBranchIds.default([]),
}).superRefine((data, ctx) => {
  if (
    data.minSemester != null &&
    data.maxSemester != null &&
    data.minSemester > data.maxSemester
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["maxSemester"],
      message: "Maximum semester must be greater than or equal to minimum semester",
    });
  }
});

export const updateOpeningSchema = openingBaseSchema
  .partial()
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.minSemester != null &&
      data.maxSemester != null &&
      data.minSemester > data.maxSemester
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["maxSemester"],
        message: "Maximum semester must be greater than or equal to minimum semester",
      });
    }
  });

export const listAdminOpeningsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(120).optional(),
  companyId: z.string().uuid().optional(),
  status: z.enum(Object.values(OPENING_STATUSES)).optional(),
  employmentType: z.enum(EMPLOYMENT_TYPES).optional(),
  workMode: z.enum(WORK_MODES).optional(),
});

export const listStudentOpeningsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
  search: z.string().trim().max(120).optional(),
  companyId: z.string().uuid().optional(),
  employmentType: z.enum(EMPLOYMENT_TYPES).optional(),
  workMode: z.enum(WORK_MODES).optional(),
  eligibilityStatus: z.enum(["ELIGIBLE", "INELIGIBLE", "NEEDS_REVIEW"]).optional(),
  sortBy: z.enum(["deadline", "newest"]).optional().default("deadline"),
});
