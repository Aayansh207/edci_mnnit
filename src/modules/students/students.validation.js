import { z } from "zod";

export const createStudentProfileSchema = z.object({
  enrollmentNumber: z.string().trim().min(3).max(40),
  fullName: z.string().trim().min(2).max(120),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{10,15}$/, "Phone number must be 10 to 15 characters"),
  branchId: z.string().uuid(),
  batchYear: z.coerce.number().int().min(2020).max(2035),
  currentSemester: z.coerce.number().int().min(1).max(10),
});

export const updateStudentProfileSchema = createStudentProfileSchema.partial();

export const QUALIFICATION_TYPES = [
  "CLASS_10",
  "CLASS_12",
  "DIPLOMA",
  "UG",
  "PG",
  "OTHER",
];

const academicFields = z.object({
  qualification: z.enum(QUALIFICATION_TYPES),
  institution: z.string().trim().min(2).max(200),
  boardOrUniversity: z.string().trim().min(2).max(200),
  passingYear: z.coerce.number().int().min(2000).max(2035),
  percentageOrCgpa: z.coerce.number().min(0).max(100),
  backlogs: z.coerce.number().int().min(0).max(50),
});

export const createAcademicSchema = academicFields.extend({ backlogs: academicFields.shape.backlogs.default(0) });
export const updateAcademicSchema = academicFields.partial();
