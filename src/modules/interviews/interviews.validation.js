import { z } from "zod";
import {
  INTERVIEW_MODES,
  INTERVIEW_RECOMMENDATIONS,
  INTERVIEW_STATUSES,
  isHttpsMeetingLink,
} from "./interviews.constants.js";

const optionalTrimmedString = (max) =>
  z.preprocess(
    (val) => (typeof val === "string" && val.trim() === "" ? null : val),
    z.string().trim().max(max).nullable().optional()
  );

const dateTimeSchema = z.preprocess((val) => {
  if (val instanceof Date) return val;
  if (typeof val === "string") return new Date(val.trim());
  return val;
}, z.date({ error: "Must be a valid ISO-8601 date/time" }));

const optionalDateTimeSchema = z.preprocess((val) => {
  if (val === undefined || val === null || (typeof val === "string" && val.trim() === "")) {
    return null;
  }
  if (val instanceof Date) return val;
  if (typeof val === "string") return new Date(val.trim());
  return val;
}, z.date({ error: "Must be a valid ISO-8601 date/time" }).nullable().optional());

export const createInterviewSchema = z
  .object({
    applicationId: z.string().uuid("Application ID must be a valid UUID"),
    roundNumber: z.coerce.number().int().min(1).max(20).optional(),
    title: z.string().trim().min(2, "Interview title is required").max(160),
    scheduledAt: dateTimeSchema,
    endAt: optionalDateTimeSchema,
    mode: z.enum(INTERVIEW_MODES),
    venue: optionalTrimmedString(255),
    meetingLink: z.preprocess(
      (val) => (typeof val === "string" && val.trim() === "" ? null : val),
      z.string().trim().url("Meeting link must be a valid URL").max(500).nullable().optional()
    ),
    instructions: optionalTrimmedString(4000),
  })
  .superRefine((data, ctx) => {
    if (data.endAt && data.endAt <= data.scheduledAt) {
      ctx.addIssue({
        code: "custom",
        path: ["endAt"],
        message: "End time must be after scheduled start time",
      });
    }
    if (data.mode === "ONLINE") {
      if (!data.meetingLink || !isHttpsMeetingLink(data.meetingLink)) {
        ctx.addIssue({
          code: "custom",
          path: ["meetingLink"],
          message: "Online interviews require an HTTPS meeting link",
        });
      }
    } else if (data.mode === "OFFLINE" && !data.venue) {
      ctx.addIssue({
        code: "custom",
        path: ["venue"],
        message: "In-person interviews require a venue",
      });
    }
  });

export const updateInterviewSchema = z
  .object({
    roundNumber: z.coerce.number().int().min(1).max(20).optional(),
    title: z.string().trim().min(2).max(160).optional(),
    scheduledAt: dateTimeSchema.optional(),
    endAt: optionalDateTimeSchema,
    mode: z.enum(INTERVIEW_MODES).optional(),
    venue: optionalTrimmedString(255),
    meetingLink: z.preprocess(
      (val) => (typeof val === "string" && val.trim() === "" ? null : val),
      z.string().trim().url("Meeting link must be a valid URL").max(500).nullable().optional()
    ),
    instructions: optionalTrimmedString(4000),
    status: z.enum(INTERVIEW_STATUSES).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.meetingLink && !isHttpsMeetingLink(data.meetingLink)) {
      ctx.addIssue({
        code: "custom",
        path: ["meetingLink"],
        message: "Meeting link must use HTTPS",
      });
    }
    if (data.scheduledAt && data.endAt && data.endAt <= data.scheduledAt) {
      ctx.addIssue({
        code: "custom",
        path: ["endAt"],
        message: "End time must be after scheduled start time",
      });
    }
  });

export const createInterviewFeedbackSchema = z.object({
  rating: z.preprocess(
    (val) => (val === "" || val === undefined || val === null ? null : val),
    z.coerce.number().min(0).max(10).nullable().optional()
  ),
  feedback: z.string().trim().min(2, "Feedback notes are required").max(5000),
  recommendation: z.preprocess(
    (val) => (val === "" || val === undefined || val === null ? null : val),
    z.enum(INTERVIEW_RECOMMENDATIONS).nullable().optional()
  ),
});

export const listAdminInterviewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  status: z.enum(INTERVIEW_STATUSES).optional(),
  applicationId: z.string().uuid().optional(),
  openingId: z.string().uuid().optional(),
  search: z.string().trim().max(120).optional(),
});

export const listStudentInterviewsQuerySchema = z.object({
  upcoming: z.enum(["true", "false"]).optional().transform((value) => value === "true"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(INTERVIEW_STATUSES).optional(),
});
