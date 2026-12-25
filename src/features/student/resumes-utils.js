export const MAX_RESUME_SIZE_BYTES = 1 * 1024 * 1024; // 1 MB (1,048,576 bytes)
export const ALLOWED_RESUME_MIME = "application/pdf";

/**
 * Formats byte count into a human-readable string.
 */
export function formatFileSize(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return "0 B";
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Formats an ISO timestamp for display.
 */
export function formatUploadDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

/**
 * Checks whether a signed download URL timestamp (unix seconds or ISO) has expired.
 */
export function isSignedUrlExpired(expiresAt) {
  if (!expiresAt) return false;
  const expiryMs =
    typeof expiresAt === "number"
      ? expiresAt * 1000
      : new Date(expiresAt).getTime();
  if (Number.isNaN(expiryMs)) return false;
  return expiryMs <= Date.now();
}

/**
 * Client-side validation mirroring src/modules/resumes/resumes.validation.js.
 */
export function validateResumeSelection({ title, file }) {
  const errors = {};
  const trimmedTitle = (title ?? "").trim();

  if (trimmedTitle.length < 2) {
    errors.title = "Resume title must be at least 2 characters.";
  } else if (trimmedTitle.length > 100) {
    errors.title = "Resume title must be at most 100 characters.";
  }

  return { ...errors, ...validateResumeFile(file) };
}

export function validateResumeFile(file) {
  const errors = {};
  if (!file) {
    errors.file = "Choose a PDF résumé.";
    return errors;
  }

  const name = (file.name ?? "").trim();
  if (!name || name.length > 255) {
    errors.file = "File name must be between 1 and 255 characters.";
  } else if (!name.toLowerCase().endsWith(".pdf")) {
    errors.file = "Only files with a .pdf extension are allowed.";
  } else if (file.type && file.type !== ALLOWED_RESUME_MIME) {
    errors.file = "Only PDF resumes (application/pdf) are supported.";
  } else if (file.size <= 0) {
    errors.file = "Selected PDF file is empty.";
  } else if (file.size > MAX_RESUME_SIZE_BYTES) {
    errors.file = "Resume file size cannot exceed 1 MB (1,048,576 bytes).";
  }

  return errors;
}
