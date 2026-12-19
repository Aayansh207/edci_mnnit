import { z } from "zod";

export const ALLOWED_RESUME_MIME_TYPES = ["application/pdf"];
export const MAX_RESUME_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const createResumeSchema = z.object({
  title: z.string().trim().min(2).max(100),
  originalName: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .refine((name) => name.toLowerCase().endsWith(".pdf"), {
      message: "Resume file must have a .pdf extension",
    }),
  mimeType: z.literal("application/pdf", {
    errorMap: () => ({ message: "Only PDF resumes (application/pdf) are supported" }),
  }),
  sizeBytes: z.coerce
    .number()
    .int()
    .positive("File size must be greater than 0")
    .max(MAX_RESUME_SIZE_BYTES, "Resume file size cannot exceed 5 MB"),
  isDefault: z.boolean().optional().default(false),
});

export const completeResumeSchema = z
  .object({
    isDefault: z.boolean().optional(),
  })
  .optional()
  .default({});
