export const OTHER_BRANCH_VALUE = "__other__";

// Keep the rest of the active catalogue in the order supplied by the API.
const BRANCH_PRIORITY = new Map([["CSE", 0], ["ECE", 1], ["EE", 2]]);

export function orderProfileBranches(branches) {
  const priority = (branch) => BRANCH_PRIORITY.get(branch.code) ?? BRANCH_PRIORITY.size;
  return [...branches].sort((a, b) => priority(a) - priority(b));
}

export const FIELD_LABELS = {
  enrollmentNumber: "Enrollment number",
  fullName: "Full name",
  phone: "Phone number",
  secondaryEmail: "Secondary email",
  course: "Course",
  branchId: "Branch",
  customBranch: "Custom branch",
  batchYear: "Batch year",
  currentSemester: "Current semester",
  academics: "Academic record",
};

export const BACKEND_PROFILE_KEYS = [
  "enrollmentNumber",
  "fullName",
  "phone",
  "branchId",
  "batchYear",
  "currentSemester",
];

export const LOCAL_PREVIEW_KEYS = ["secondaryEmail", "course", "customBranch"];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHONE_CHARS_REGEX = /^[0-9+\-\s]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const EMPTY_PROFILE_FORM = {
  enrollmentNumber: "",
  fullName: "",
  phone: "",
  secondaryEmail: "",
  course: "",
  branchId: "",
  customBranch: "",
  batchYear: "",
  currentSemester: "",
};

/**
 * Converts a backend StudentProfile object (plus optional locally stored preview fields)
 * into controlled string form values. Blank fields stay "" so empty inputs are never confused with 0.
 */
export function profileToForm(profile, localExtras = null) {
  const extras = localExtras && typeof localExtras === "object" ? localExtras : {};
  const backendCustomBranch =
    profile?.customBranch == null ? "" : String(profile.customBranch);
  const customBranch =
    backendCustomBranch || (extras.customBranch == null ? "" : String(extras.customBranch));
  const rawBranchId = profile?.branchId == null ? "" : String(profile.branchId);
  const branchId = customBranch ? OTHER_BRANCH_VALUE : rawBranchId;

  if (!profile) {
    return {
      ...EMPTY_PROFILE_FORM,
      secondaryEmail: extras.secondaryEmail == null ? "" : String(extras.secondaryEmail),
      course: extras.course == null ? "" : String(extras.course),
      customBranch,
      branchId: customBranch ? OTHER_BRANCH_VALUE : "",
    };
  }

  return {
    enrollmentNumber:
      profile.enrollmentNumber == null ? "" : String(profile.enrollmentNumber),
    fullName: profile.fullName == null ? "" : String(profile.fullName),
    phone: profile.phone == null ? "" : String(profile.phone),
    secondaryEmail:
      profile.secondaryEmail != null
        ? String(profile.secondaryEmail)
        : extras.secondaryEmail == null
          ? ""
          : String(extras.secondaryEmail),
    course:
      profile.course != null
        ? String(profile.course)
        : extras.course == null
          ? ""
          : String(extras.course),
    branchId,
    customBranch,
    batchYear: profile.batchYear == null ? "" : String(profile.batchYear),
    currentSemester:
      profile.currentSemester == null ? "" : String(profile.currentSemester),
  };
}

/**
 * Extracts preview-only fields (pending backend contract) from a form object.
 */
export function extractLocalExtras(form) {
  return {
    secondaryEmail: (form.secondaryEmail ?? "").trim(),
    course: (form.course ?? "").trim(),
    customBranch:
      form.branchId === OTHER_BRANCH_VALUE
        ? (form.customBranch ?? "").trim()
        : "",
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
 * Builds the PATCH payload containing only currently supported backend fields.
 * - First-time creation sends the mandatory backend fields (excluding custom branch placeholder).
 * - Subsequent edits send only changed backend fields.
 * - Pending contract fields (secondaryEmail, course, customBranch) are excluded from the API payload.
 */
export function buildProfilePayload(form, baseline, isCreate) {
  const keys = isCreate
    ? BACKEND_PROFILE_KEYS
    : getChangedProfileKeys(form, baseline).filter((key) =>
        BACKEND_PROFILE_KEYS.includes(key)
      );

  const payload = {};
  for (const key of keys) {
    const raw = (form[key] ?? "").trim();
    if (key === "branchId" && raw === OTHER_BRANCH_VALUE) {
      continue;
    }
    if (key === "batchYear" || key === "currentSemester") {
      payload[key] = parseStrictInt(raw);
    } else {
      payload[key] = raw;
    }
  }
  return payload;
}

/**
 * Client-side validation mirroring src/modules/students/students.validation.js
 * plus S1 preview fields (secondaryEmail, course, customBranch).
 */
export function validateProfileForm(form, isCreate, baseline) {
  const keys = isCreate
    ? Object.keys(EMPTY_PROFILE_FORM)
    : getChangedProfileKeys(form, baseline);

  const errors = {};
  const isOtherBranch = (form.branchId ?? "").trim() === OTHER_BRANCH_VALUE;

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

    if (key === "secondaryEmail") {
      if (value && !EMAIL_REGEX.test(value)) {
        errors.secondaryEmail = "Enter a valid secondary email address.";
      } else if (value.length > 160) {
        errors.secondaryEmail =
          "Secondary email must be at most 160 characters.";
      }
    }

    if (key === "course") {
      if (value.length > 120) {
        errors.course = "Course must be at most 120 characters.";
      }
    }

    if (key === "branchId") {
      if (value === OTHER_BRANCH_VALUE) {
        const custom = (form.customBranch ?? "").trim();
        if (custom.length < 2) {
          errors.customBranch = "Please specify your branch name.";
        }
      } else if (!value || !UUID_REGEX.test(value)) {
        errors.branchId = "Please select an active branch.";
      }
    }

    if (key === "customBranch" && isOtherBranch) {
      if (value.length < 2) {
        errors.customBranch = "Branch name must be at least 2 characters.";
      } else if (value.length > 120) {
        errors.customBranch = "Branch name must be at most 120 characters.";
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
  const fieldErrors = validateProfileForm(form, true, EMPTY_PROFILE_FORM);
  const missingFields = BACKEND_PROFILE_KEYS.filter((key) => {
    if (key === "branchId" && form.branchId === OTHER_BRANCH_VALUE) {
      return Boolean(fieldErrors.customBranch);
    }
    return Boolean(fieldErrors[key]);
  });

  const hasAcademics = Array.isArray(serverCompletion?.missingFields)
    ? !serverCompletion.missingFields.includes("academics")
    : false;
  if (!hasAcademics) {
    missingFields.push("academics");
  }

  const totalChecks = BACKEND_PROFILE_KEYS.length + 1;
  const passedChecks = totalChecks - missingFields.length;
  const percentage = Math.round((passedChecks / totalChecks) * 100);

  return {
    percentage,
    completed: missingFields.length === 0,
    missingFields,
  };
}
