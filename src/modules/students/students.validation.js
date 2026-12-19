import { z } from "zod";

/**
 * Rejects empty strings, whitespace, null, and booleans before numeric validation
 * so blank values never silently coerce to 0.
 */
function strictNumeric(schema) {
  return z.preprocess((val) => {
    if (val === undefined) return undefined;
    if (val === null || typeof val === "boolean") return NaN;
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (trimmed === "") return NaN;
      return Number(trimmed);
    }
    return val;
  }, schema);
}

const phoneSchema = z
  .string()
  .trim()
  .regex(/^[0-9+\-\s]+$/, "Phone number may only contain digits, spaces, +, and -")
  .refine(
    (val) => {
      const digits = val.replace(/\D/g, "");
      return digits.length >= 10 && digits.length <= 15;
    },
    { message: "Phone number must contain between 10 and 15 digits" }
  );

export const createStudentProfileSchema = z.object({
  enrollmentNumber: z.string().trim().min(3).max(40),
  fullName: z.string().trim().min(2).max(120),
  phone: phoneSchema,
  branchId: z.string().uuid(),
  batchYear: strictNumeric(z.number().int().min(2020).max(2035)),
  currentSemester: strictNumeric(z.number().int().min(1).max(10)),
});

export const updateStudentProfileSchema = createStudentProfileSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one profile field must be provided",
  });

export const QUALIFICATION_TYPES = [
  "CLASS_10",
  "CLASS_12",
  "DIPLOMA",
  "UG",
  "PG",
  "OTHER",
];

export const GRADE_SCALES = ["CGPA_10", "PERCENT_100"];

export function validateScoreAgainstScale(score, gradeScale) {
  if (score == null) return true;
  if (gradeScale === "CGPA_10") {
    return score >= 0 && score <= 10;
  }
  return score >= 0 && score <= 100;
}

const academicBaseFields = {
  qualification: z.enum(QUALIFICATION_TYPES),
  institution: z.string().trim().min(2).max(200),
  boardOrUniversity: z.string().trim().min(2).max(200),
  passingYear: strictNumeric(z.number().int().min(2000).max(2035)),
  percentageOrCgpa: strictNumeric(z.number().finite().min(0).max(100)),
  gradeScale: z.enum(GRADE_SCALES),
  backlogs: strictNumeric(z.number().int().min(0).max(50)),
};

export const createAcademicSchema = z
  .object({
    ...academicBaseFields,
    gradeScale: academicBaseFields.gradeScale.default("CGPA_10"),
    backlogs: academicBaseFields.backlogs.default(0),
  })
  .superRefine((data, ctx) => {
    if (!validateScoreAgainstScale(data.percentageOrCgpa, data.gradeScale)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["percentageOrCgpa"],
        message: `Score must be between 0 and 10 when gradeScale is ${data.gradeScale}`,
      });
    }
  });

export const updateAcademicSchema = z
  .object(academicBaseFields)
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one academic field must be provided",
  })
  .superRefine((data, ctx) => {
    if (
      data.percentageOrCgpa !== undefined &&
      data.gradeScale !== undefined &&
      !validateScoreAgainstScale(data.percentageOrCgpa, data.gradeScale)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["percentageOrCgpa"],
        message: `Score must be between 0 and 10 when gradeScale is ${data.gradeScale}`,
      });
    }
  });

export const adminListStudentsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  branchId: z.string().uuid().optional(),
  batchYear: strictNumeric(z.number().int().min(2020).max(2035)).optional(),
  profileCompleted: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  page: strictNumeric(z.number().int().min(1).max(1000)).default(1),
  pageSize: strictNumeric(z.number().int().min(1).max(100)).default(20),
});

export const adminUpdateStudentSchema = z
  .object({
    enrollmentNumber: z.string().trim().min(3).max(40).optional(),
    fullName: z.string().trim().min(2).max(120).optional(),
    phone: phoneSchema.optional(),
    branchId: z.string().uuid().optional(),
    batchYear: strictNumeric(z.number().int().min(2020).max(2035)).optional(),
    currentSemester: strictNumeric(z.number().int().min(1).max(10)).optional(),
    reason: z.string().trim().min(3).max(500),
  })
  .refine(
    (obj) => {
      const { reason: _r, ...rest } = obj;
      return Object.keys(rest).length > 0;
    },
    { message: "At least one student profile field must be provided for update" }
  );
