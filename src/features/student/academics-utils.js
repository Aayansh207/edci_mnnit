export const QUALIFICATION_OPTIONS = [
  { value: "UG", label: "Undergraduate (UG)" },
  { value: "PG", label: "Postgraduate (PG)" },
  { value: "DIPLOMA", label: "Diploma" },
  { value: "CLASS_12", label: "Class 12" },
  { value: "CLASS_10", label: "Class 10" },
  { value: "OTHER", label: "Other" },
];

export const QUALIFICATION_LABELS = Object.fromEntries(
  QUALIFICATION_OPTIONS.map((item) => [item.value, item.label])
);

export const GRADE_SCALE_OPTIONS = [
  { value: "CGPA_10", label: "CGPA (0–10 scale)" },
  { value: "PERCENT_100", label: "Percentage (0–100 scale)" },
];

export const GRADE_SCALE_LABELS = {
  CGPA_10: "CGPA / 10",
  PERCENT_100: "%",
};

export const EMPTY_ACADEMIC_FORM = {
  qualification: "UG",
  institution: "",
  boardOrUniversity: "",
  passingYear: "",
  gradeScale: "",
  percentageOrCgpa: "",
  backlogs: "",
};

/**
 * Checks whether a stored record has a missing or unsupported grade scale.
 */
export function isUnknownGradeScale(gradeScale) {
  return gradeScale !== "CGPA_10" && gradeScale !== "PERCENT_100";
}

/**
 * Formats score and scale without inventing any conversion between scales.
 */
export function formatAcademicScore(score, gradeScale) {
  if (score === null || score === undefined || score === "") return "—";
  if (gradeScale === "PERCENT_100") return `${score}%`;
  if (gradeScale === "CGPA_10") return `${score} CGPA`;
  return `${score} (unknown scale)`;
}

/**
 * Maps an API AcademicRecord to controlled string form values.
 * Blank fields stay "" so missing values are never silently coerced to 0.
 */
export function academicToForm(record) {
  if (!record) return { ...EMPTY_ACADEMIC_FORM };
  return {
    qualification: record.qualification ?? "",
    institution: record.institution ?? "",
    boardOrUniversity: record.boardOrUniversity ?? "",
    passingYear:
      record.passingYear == null ? "" : String(record.passingYear),
    gradeScale: isUnknownGradeScale(record.gradeScale) ? "" : record.gradeScale,
    percentageOrCgpa:
      record.percentageOrCgpa == null ? "" : String(record.percentageOrCgpa),
    backlogs: record.backlogs == null ? "" : String(record.backlogs),
  };
}

function parseStrictInt(raw) {
  if (typeof raw !== "string") return NaN;
  const trimmed = raw.trim();
  if (!trimmed || !/^-?\d+$/.test(trimmed)) return NaN;
  return Number(trimmed);
}

function parseStrictNumber(raw) {
  if (typeof raw !== "string") return NaN;
  const trimmed = raw.trim();
  if (!trimmed) return NaN;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : NaN;
}

/**
 * Returns the list of keys whose trimmed values changed relative to baseline.
 */
export function getChangedAcademicKeys(form, baseline) {
  return Object.keys(EMPTY_ACADEMIC_FORM).filter(
    (key) => (form[key] ?? "").trim() !== (baseline[key] ?? "").trim()
  );
}

/**
 * Validates academic form fields mirroring src/modules/students/students.validation.js.
 * Always checks score and scale together whenever either changes.
 */
export function validateAcademicForm(form, isCreate, baseline) {
  const keys = isCreate
    ? Object.keys(EMPTY_ACADEMIC_FORM)
    : getChangedAcademicKeys(form, baseline);

  const keySet = new Set(keys);
  const errors = {};

  const validQualifications = new Set(QUALIFICATION_OPTIONS.map((o) => o.value));

  if (keySet.has("qualification")) {
    if (!validQualifications.has(form.qualification)) {
      errors.qualification = "Select a valid qualification.";
    }
  }

  if (keySet.has("institution")) {
    const val = (form.institution ?? "").trim();
    if (val.length < 2) {
      errors.institution = "Institution must be at least 2 characters.";
    } else if (val.length > 200) {
      errors.institution = "Institution must be at most 200 characters.";
    }
  }

  if (keySet.has("boardOrUniversity")) {
    const val = (form.boardOrUniversity ?? "").trim();
    if (val.length < 2) {
      errors.boardOrUniversity =
        "Board or university must be at least 2 characters.";
    } else if (val.length > 200) {
      errors.boardOrUniversity =
        "Board or university must be at most 200 characters.";
    }
  }

  if (keySet.has("passingYear")) {
    const parsed = parseStrictInt(form.passingYear);
    if (Number.isNaN(parsed)) {
      errors.passingYear = "Enter a valid passing year (2000–2035).";
    } else if (parsed < 2000 || parsed > 2035) {
      errors.passingYear = "Passing year must be between 2000 and 2035.";
    }
  }

  const checkScoreAndScale =
    isCreate || keySet.has("gradeScale") || keySet.has("percentageOrCgpa");

  if (checkScoreAndScale) {
    const scale = (form.gradeScale ?? "").trim();
    if (isUnknownGradeScale(scale)) {
      errors.gradeScale = "Select a grade scale (CGPA or Percentage).";
    }

    const score = parseStrictNumber(form.percentageOrCgpa);
    if (Number.isNaN(score)) {
      errors.percentageOrCgpa = "Enter a valid score.";
    } else if (scale === "CGPA_10" && (score < 0 || score > 10)) {
      errors.percentageOrCgpa =
        "Score must be between 0 and 10 when grade scale is CGPA.";
    } else if (scale === "PERCENT_100" && (score < 0 || score > 100)) {
      errors.percentageOrCgpa =
        "Score must be between 0 and 100 when grade scale is Percentage.";
    }
  }

  if (keySet.has("backlogs")) {
    const parsed = parseStrictInt(form.backlogs);
    if (Number.isNaN(parsed)) {
      errors.backlogs = "Enter a valid backlog count (0–50).";
    } else if (parsed < 0 || parsed > 50) {
      errors.backlogs = "Backlogs must be between 0 and 50.";
    }
  }

  return errors;
}

/**
 * Builds POST (create) or PATCH (edit) payload.
 * On edit, untouched fields are omitted so blank values never overwrite existing data.
 * If either score or gradeScale changes, both are included so the server validates them together.
 */
export function buildAcademicPayload(form, baseline, isCreate) {
  const keys = isCreate
    ? Object.keys(EMPTY_ACADEMIC_FORM)
    : getChangedAcademicKeys(form, baseline);

  const keySet = new Set(keys);
  if (!isCreate && (keySet.has("gradeScale") || keySet.has("percentageOrCgpa"))) {
    keySet.add("gradeScale");
    keySet.add("percentageOrCgpa");
  }

  const payload = {};
  for (const key of keySet) {
    const raw = (form[key] ?? "").trim();
    if (key === "passingYear" || key === "backlogs") {
      payload[key] = parseStrictInt(raw);
    } else if (key === "percentageOrCgpa") {
      payload[key] = parseStrictNumber(raw);
    } else {
      payload[key] = raw;
    }
  }

  return payload;
}
