export const FIELD_LABELS = {
  enrollmentNumber: "Enrollment number",
  fullName: "Full name",
  phone: "Phone number",
  branchId: "Branch",
  batchYear: "Batch year",
  currentSemester: "Current semester",
  academics: "Academic record",
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHONE_CHARS_REGEX = /^[0-9+\-\s]+$/;

export const EMPTY_PROFILE_FORM = {
  enrollmentNumber: "",
  fullName: "",
  phone: "",
  branchId: "",
  batchYear: "",
  currentSemester: "",
};

/**
 * Converts a backend StudentProfile object into controlled string form values.
 * Blank fields stay "" so empty inputs are never confused with 0.
 */
export function profileToForm(profile) {
  if (!profile) return { ...EMPTY_PROFILE_FORM };
  return {
    enrollmentNumber:
      profile.enrollmentNumber == null ? "" : String(profile.enrollmentNumber),
    fullName: profile.fullName == null ? "" : String(profile.fullName),
    phone: profile.phone == null ? "" : String(profile.phone),
    branchId: profile.branchId == null ? "" : String(profile.branchId),
    batchYear: profile.batchYear == null ? "" : String(profile.batchYear),
    currentSemester:
      profile.currentSemester == null ? "" : String(profile.currentSemester),
  };
}

/**
 * Parses an integer input strictly (rejects blank strings and decimals).
 */
function parseStrictInt(raw) {
  if (typeof raw !== "string") return NaN;
  const trimmed = raw.trim();
  if (!trimmed || !/^-?\d+$/.test(trimmed)) return NaN;
  return Number(trimmed);
}

/**
 * Returns the list of keys whose trimmed values differ from the saved baseline.
 */
export function getChangedProfileKeys(form, baseline) {
  return Object.keys(EMPTY_PROFILE_FORM).filter(
    (key) => (form[key] ?? "").trim() !== (baseline[key] ?? "").trim()
  );
}

/**
 * Builds the PATCH payload.
 * - First-time creation sends all 6 mandatory fields.
 * - Subsequent edits send only changed fields.
 */
export function buildProfilePayload(form, baseline, isCreate) {
  const keys = isCreate
    ? Object.keys(EMPTY_PROFILE_FORM)
    : getChangedProfileKeys(form, baseline);

  const payload = {};
  for (const key of keys) {
    const raw = (form[key] ?? "").trim();
    if (key === "batchYear" || key === "currentSemester") {
      payload[key] = parseStrictInt(raw);
    } else {
      payload[key] = raw;
    }
  }
  return payload;
}

/**
 * Client-side validation mirroring src/modules/students/students.validation.js.
 */
export function validateProfileForm(form, isCreate, baseline) {
  const keys = isCreate
    ? Object.keys(EMPTY_PROFILE_FORM)
    : getChangedProfileKeys(form, baseline);

  const errors = {};

  for (const key of keys) {
    const value = (form[key] ?? "").trim();

    if (key === "enrollmentNumber") {
      if (value.length < 3) {
        errors.enrollmentNumber =
          "Enrollment number must be at least 3 characters.";
      } else if (value.length > 40) {
        errors.enrollmentNumber =
          "Enrollment number must be at most 40 characters.";
      }
    }

    if (key === "fullName") {
      if (value.length < 2) {
        errors.fullName = "Full name must be at least 2 characters.";
      } else if (value.length > 120) {
        errors.fullName = "Full name must be at most 120 characters.";
      }
    }

    if (key === "phone") {
      const digits = value.replace(/\D/g, "");
      if (!value || !PHONE_CHARS_REGEX.test(value)) {
        errors.phone =
          "Phone number may only contain digits, spaces, +, and -.";
      } else if (digits.length < 10 || digits.length > 15) {
        errors.phone = "Phone number must contain between 10 and 15 digits.";
      }
    }

    if (key === "branchId") {
      if (!value || !UUID_REGEX.test(value)) {
        errors.branchId = "Please select an active branch.";
      }
    }

    if (key === "batchYear") {
      const parsed = parseStrictInt(value);
      if (Number.isNaN(parsed)) {
        errors.batchYear = "Enter a valid whole batch year (2020–2035).";
      } else if (parsed < 2020 || parsed > 2035) {
        errors.batchYear = "Batch year must be between 2020 and 2035.";
      }
    }

    if (key === "currentSemester") {
      const parsed = parseStrictInt(value);
      if (Number.isNaN(parsed)) {
        errors.currentSemester = "Enter a valid semester (1–10).";
      } else if (parsed < 1 || parsed > 10) {
        errors.currentSemester = "Current semester must be between 1 and 10.";
      }
    }
  }

  return errors;
}

/**
 * Computes a live client-side preview of profile completion matching the
 * backend formula (6 mandatory profile fields + at least 1 academic record).
 * Academic completion always comes from the server response.
 */
export function computeLiveCompletion(form, serverCompletion) {
  const keys = Object.keys(EMPTY_PROFILE_FORM);
  const fieldErrors = validateProfileForm(form, true, EMPTY_PROFILE_FORM);
  const missingFields = keys.filter((key) => Boolean(fieldErrors[key]));

  const hasAcademics = Array.isArray(serverCompletion?.missingFields)
    ? !serverCompletion.missingFields.includes("academics")
    : false;
  if (!hasAcademics) {
    missingFields.push("academics");
  }

  const totalChecks = keys.length + 1;
  const passedChecks = totalChecks - missingFields.length;
  const percentage = Math.round((passedChecks / totalChecks) * 100);

  return {
    percentage,
    completed: missingFields.length === 0,
    missingFields,
  };
}
