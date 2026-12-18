import { z } from "zod";

export const NOTIFICATION_TYPES = [
  "OPENING_PUBLISHED",
  "APPLICATION_SUBMITTED",
  "APPLICATION_VERIFIED",
  "APPLICATION_SHORTLISTED",
  "APPLICATION_REJECTED",
  "INTERVIEW_SCHEDULED",
  "INTERVIEW_RESCHEDULED",
  "INTERVIEW_CANCELLED",
  "DECISION_UPDATED",
  "SYSTEM",
];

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

export const listStudentNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
  isRead: optionalBooleanQuery,
  type: z.enum(NOTIFICATION_TYPES).optional(),
});
