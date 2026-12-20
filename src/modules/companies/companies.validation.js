import { z } from "zod";

export const COMPANY_STATUSES = ["ACTIVE", "INACTIVE"];

const optionalTrimmedString = (max) =>
  z.preprocess(
    (val) => (typeof val === "string" && val.trim() === "" ? null : val),
    z.string().trim().max(max).nullable().optional()
  );

const optionalUrl = z.preprocess(
  (val) => (typeof val === "string" && val.trim() === "" ? null : val),
  z
    .string()
    .trim()
    .url("Website must be a valid URL (including http:// or https://)")
    .max(255)
    .nullable()
    .optional()
);

const optionalEmail = z.preprocess(
  (val) => (typeof val === "string" && val.trim() === "" ? null : val),
  z.string().trim().email("Contact email must be a valid email address").max(160).nullable().optional()
);

const optionalUuid = z.preprocess(
  (val) => (typeof val === "string" && val.trim() === "" ? null : val),
  z.string().uuid().nullable().optional()
);

const companyEditableFields = z.object({
  name: z.string().trim().min(2, "Company name must be at least 2 characters").max(150),
  description: optionalTrimmedString(4000),
  website: optionalUrl,
  industry: optionalTrimmedString(100),
  location: optionalTrimmedString(120),
  logoFileId: optionalUuid,
  contactPerson: optionalTrimmedString(120),
  contactEmail: optionalEmail,
  contactPhone: z.preprocess(
    (val) => (typeof val === "string" && val.trim() === "" ? null : val),
    z
      .string()
      .trim()
      .regex(/^[0-9+\-\s()]{7,20}$/, "Contact phone must be 7 to 20 valid characters")
      .nullable()
      .optional()
  ),
  adminNotes: optionalTrimmedString(4000),
});

export const createCompanySchema = companyEditableFields.extend({
  status: z.enum(COMPANY_STATUSES).default("ACTIVE"),
});

// Status changes are exclusively managed via PATCH /api/v1/admin/companies/:id/status.
// `.strict()` ensures `status` and unexpected keys are explicitly rejected with 422.
export const updateCompanySchema = companyEditableFields.partial().strict();

export const updateCompanyStatusSchema = z.object({
  status: z.enum(COMPANY_STATUSES),
});

export const listCompaniesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(120).optional(),
  status: z.enum(COMPANY_STATUSES).optional(),
  industry: z.string().trim().max(100).optional(),
});
