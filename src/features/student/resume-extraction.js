import { validateResumeFile } from "./resumes-utils.js";
import { EMPTY_ACADEMIC_FORM, academicToForm } from "./academics-utils.js";

const QUALIFICATION_PATTERNS = [
  { value: "PG", regex: /\b(m\.?\s*tech|m\.?\s*sc|mba|mca|postgraduate|master(?:'s)?)\b/i },
  { value: "UG", regex: /\b(b\.?\s*tech|b\.?\s*e|b\.?\s*sc|bca|undergraduate|bachelor(?:'s)?)\b/i },
  { value: "DIPLOMA", regex: /\b(diploma|polytechnic)\b/i },
  { value: "CLASS_12", regex: /\b(class\s*(?:xii|12)|12th|hsc|intermediate|senior secondary)\b/i },
  { value: "CLASS_10", regex: /\b(class\s*(?:x|10)|10th|ssc|matriculation|high school)\b/i },
];

const INSTITUTION_REGEX =
  /\b((?:motilal nehru national institute of technology|indian institute of technology|national institute of technology|[A-Z][A-Za-z.&' -]{2,60}\s+(?:institute|university|college|school|academy))[A-Za-z.,' -]{0,40})/i;

const BOARD_REGEX =
  /\b(CBSE|ICSE|ISC|UP Board|MNNIT Allahabad|AKTU|State Board|University of [A-Za-z ]{2,40}|[A-Z][A-Za-z ]{2,40}\s+University)\b/i;

const CGPA_REGEX =
  /\b(?:cgpa|cpi|gpa)\s*[:=-]?\s*(10(?:\.0{1,2})?|[0-9](?:\.[0-9]{1,2})?)(?:\s*\/\s*10)?/i;

const PERCENT_REGEX =
  /\b(?:percentage|percent|marks|score)?\s*[:=-]?\s*(100(?:\.0{1,2})?|[4-9][0-9](?:\.[0-9]{1,2})?)\s*%/i;

const YEAR_REGEX =
  /\b(?:class of|batch|passing year|year of passing|expected|graduat(?:ion|ing)|20[0-3][0-9])\D{0,10}(20[0-3][0-9])\b/i;

const FALLBACK_YEAR_REGEX = /\b(20[1-3][0-9])\b/g;

const BACKLOGS_REGEX =
  /\b(?:active\s+)?backlogs?\s*[:=-]?\s*([0-9]{1,2})\b/i;

/**
 * Decodes literal PDF text strings inside parentheses (e.g. `(Hello World) Tj`)
 * from an ArrayBuffer/Uint8Array without persisting or logging raw content.
 */
export function extractTextFromPdfBytes(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) return "";
  let latin = "";
  const limit = Math.min(bytes.length, 1024 * 1024);
  for (let i = 0; i < limit; i += 1) {
    latin += String.fromCharCode(bytes[i]);
  }

  const chunks = [];
  const tjRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
  let match = tjRegex.exec(latin);
  while (match !== null) {
    chunks.push(match[1].replace(/\\([()\\])/g, "$1"));
    match = tjRegex.exec(latin);
  }

  if (chunks.length === 0) {
    const parenRegex = /\(([^()\\]{3,}(?:\\.[^()\\]*)*)\)/g;
    match = parenRegex.exec(latin);
    while (match !== null) {
      const cleaned = match[1].replace(/\\([()\\])/g, "$1").trim();
      if (/[A-Za-z0-9]/.test(cleaned)) {
        chunks.push(cleaned);
      }
      match = parenRegex.exec(latin);
    }
  }

  return chunks.join(" ").replace(/\s+/g, " ").trim();
}

/**
 * Extracts academic draft fields from plain text.
 * Returns only structured draft values, per-field source tags ("pdf" | "manual"),
 * and user-facing warnings. Raw input text is never included in the result.
 */
export function parseAcademicDraftFromText(rawText) {
  const text = typeof rawText === "string" ? rawText.replace(/\s+/g, " ").trim() : "";

  const fields = { ...EMPTY_ACADEMIC_FORM, qualification: "" };
  const sources = Object.fromEntries(
    Object.keys(EMPTY_ACADEMIC_FORM).map((key) => [key, "manual"])
  );
  const warnings = [];

  if (text.length < 12) {
    return {
      fields,
      sources,
      scannedLikely: true,
      extractedCount: 0,
      warnings: [
        "No readable text was found in this PDF. It may be a scanned document. Please enter your academic details manually.",
      ],
    };
  }

  for (const item of QUALIFICATION_PATTERNS) {
    if (item.regex.test(text)) {
      fields.qualification = item.value;
      sources.qualification = "pdf";
      break;
    }
  }

  const instMatch = text.match(/\b(Motilal Nehru National Institute of Technology(?:,? Allahabad)?|MNNIT Allahabad)\b/i)
    || text.match(INSTITUTION_REGEX);
  if (instMatch && instMatch[1]) {
    const cleaned = instMatch[1].trim().replace(/[.,;:\-]+$/, "");
    if (cleaned.length >= 2 && cleaned.length <= 200) {
      fields.institution = cleaned;
      sources.institution = "pdf";
    }
  }

  const boardMatch = text.match(BOARD_REGEX);
  if (boardMatch && boardMatch[1]) {
    const cleaned = boardMatch[1].trim().replace(/[.,;:\-]+$/, "");
    if (cleaned.length >= 2 && cleaned.length <= 200) {
      fields.boardOrUniversity = cleaned;
      sources.boardOrUniversity = "pdf";
    }
  }

  const cgpaMatch = text.match(CGPA_REGEX);
  const pctMatch = text.match(PERCENT_REGEX);
  if (cgpaMatch && cgpaMatch[1]) {
    const score = Number(cgpaMatch[1]);
    if (Number.isFinite(score) && score >= 0 && score <= 10) {
      fields.gradeScale = "CGPA_10";
      fields.percentageOrCgpa = String(score);
      sources.gradeScale = "pdf";
      sources.percentageOrCgpa = "pdf";
    }
  } else if (pctMatch && pctMatch[1]) {
    const score = Number(pctMatch[1]);
    if (Number.isFinite(score) && score >= 0 && score <= 100) {
      fields.gradeScale = "PERCENT_100";
      fields.percentageOrCgpa = String(score);
      sources.gradeScale = "pdf";
      sources.percentageOrCgpa = "pdf";
    }
  }

  const yearMatch = text.match(YEAR_REGEX);
  if (yearMatch && yearMatch[1]) {
    const year = Number(yearMatch[1]);
    if (year >= 2000 && year <= 2035) {
      fields.passingYear = String(year);
      sources.passingYear = "pdf";
    }
  } else {
    const fallbackMatches = [...text.matchAll(FALLBACK_YEAR_REGEX)]
      .map((m) => Number(m[1]))
      .filter((y) => y >= 2000 && y <= 2035);
    if (fallbackMatches.length > 0) {
      fields.passingYear = String(Math.max(...fallbackMatches));
      sources.passingYear = "pdf";
      warnings.push(
        "Passing year was inferred from the PDF. Please verify before saving."
      );
    }
  }

  const backlogsMatch = text.match(BACKLOGS_REGEX);
  if (backlogsMatch && backlogsMatch[1]) {
    const count = Number(backlogsMatch[1]);
    if (Number.isInteger(count) && count >= 0 && count <= 50) {
      fields.backlogs = String(count);
      sources.backlogs = "pdf";
    }
  }

  const extractedCount = Object.values(sources).filter((s) => s === "pdf").length;
  if (extractedCount === 0) {
    warnings.push(
      "Could not confidently extract academic fields from this PDF. Please review and fill them in manually."
    );
  } else if (extractedCount < Object.keys(EMPTY_ACADEMIC_FORM).length) {
    warnings.push(
      "Some fields could not be found in the PDF and are marked for manual entry."
    );
  }

  return {
    fields,
    sources,
    scannedLikely: false,
    extractedCount,
    warnings,
  };
}

// Only structured fields enter React state. Keep the PDF, text and worker local
// to this import, including when the document is unreadable or password protected.
export async function extractAcademicDraftFromFile(file) {
  const errors = validateResumeFile(file);
  if (errors.file) throw new Error(errors.file);

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (String.fromCharCode(...bytes.subarray(0, 5)) !== "%PDF-") {
    throw new Error("This file is not a PDF. Please choose a valid PDF résumé.");
  }

  // PDF.js ships prebuilt ES modules. Emit the browser files as local assets
  // so Webpack does not rewrite the library's own module initialization.
  const moduleUrl = typeof window === "undefined"
    ? "pdfjs-dist/legacy/build/pdf.mjs"
    : new URL("pdfjs-dist/legacy/build/pdf.min.mjs", import.meta.url).href;
  /** @type {typeof import("pdfjs-dist/legacy/build/pdf.mjs")} */
  const pdf = await import(/* webpackIgnore: true */ moduleUrl);
  if (typeof window !== "undefined") {
    pdf.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
      import.meta.url
    ).toString();
  }
  const task = pdf.getDocument({
    data: bytes, isEvalSupported: false, useWorkerFetch: false,
    useWasm: false, verbosity: pdf.VerbosityLevel.ERRORS,
  });
  try {
    const document = await task.promise;
    const lines = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      lines.push(content.items.map((part) => "str" in part ? part.str : "").join(" "));
      page.cleanup();
    }
    return parseAcademicDraftFromText(lines.join("\n"));
  } catch (error) {
    throw new Error(error?.name === "PasswordException"
      ? "Choose an unlocked PDF or enter your details manually."
      : "Unable to read this PDF. Try a different file or enter your details manually.");
  } finally {
    await task.destroy();
  }
}

// Never pick an arbitrary record when multiple qualifications could match a PDF.
export function matchAcademicRecord(records, { qualification, passingYear }) {
  const matches = records.filter((record) =>
    (!qualification || record.qualification === qualification) &&
    (!passingYear || String(record.passingYear) === String(passingYear))
  );
  return matches.length === 1 ? matches[0] : null;
}

// Preserve saved values when a replacement PDF only contains partial information.
export function reviewAcademicDraft(draft, record) {
  const fields = { ...draft.fields };
  const sources = { ...draft.sources };
  if (record) {
    const saved = academicToForm(record);
    for (const key of Object.keys(saved)) {
      if (sources[key] !== "pdf" && saved[key] !== "") {
        fields[key] = saved[key];
        sources[key] = "saved";
      }
    }
  }
  return { fields, sources };
}
