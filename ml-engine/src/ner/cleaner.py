"""Step 4: Structural validation, noise cleaning, and overlap resolution for NER spans."""

from __future__ import annotations

import re
from collections import Counter
from dataclasses import dataclass
from typing import Dict, List, Set, Tuple

from src.ner.loader import RawResumeRecord, Span
from src.ner.schema import KAGGLE_ENTITY_LABELS


# Structural noise patterns (not a skill dictionary — purely structural/format artifacts)
_EMAIL_OR_URL_RE = re.compile(
    r"(https?://|www\.|indeed\.com|@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,})", re.IGNORECASE
)
_SECTION_HEADER_ONLY_RE = re.compile(
    r"^(curriculum\s+vitae|resume|work\s+experience|experience|education|"
    r"skills?|technical\s+skills?|personal\s+details?|personal\s+information|"
    r"languages?|objective|summary|profile|declaration|references?|"
    r"marital\s+status|nationality|date\s+of\s+birth|dob|email|phone|contact)$",
    re.IGNORECASE,
)
_BOILERPLATE_SKILL_DUMP_RE = re.compile(r"\(\s*less\s+than\s+1\s+year\s*\)", re.IGNORECASE)
_PURE_PUNCT_RE = re.compile(r"^[\W_]+$")
_PURE_PUNCT_OR_NUM_RE = re.compile(r"^[\W\d_]+$")
_NOISY_SKILL_GLUE_WORDS = {
    "com",
    "gmail",
    "yahoo",
    "hotmail",
    "is",
    "are",
    "was",
    "were",
    "the",
    "and",
    "for",
    "with",
    "from",
    "work",
    "company",
    "organization",
    "project",
    "projects",
    "knowledge",
    "professional",
    "personal",
    "information",
    "details",
    "ltd",
    "pvt",
}

# Lower number = higher priority when resolving overlapping spans
_LABEL_PRIORITY: Dict[str, int] = {
    "EMAIL": 1,
    "PERSON": 2,
    "COMPANY": 3,
    "DESIGNATION": 4,
    "CERTIFICATION": 5,
    "EDUCATION": 6,
    "EXPERIENCE": 7,
    "LOCATION": 8,
    "LANGUAGE": 9,
    "SKILL": 10,
    "EXPERTISE": 11,
    "COLLABORATION": 12,
    "ACTION": 13,
    "OTHER": 99,
}


@dataclass
class CleaningReport:
    records_in: int = 0
    records_out: int = 0
    spans_in: int = 0
    spans_out: int = 0
    dropped_unknown_label: int = 0
    dropped_empty_or_punct: int = 0
    dropped_skill_noise: int = 0
    dropped_overlap: int = 0
    trimmed_boundaries: int = 0


def _trim_span(text: str, start: int, end: int) -> Tuple[int, int]:
    """Strip leading/trailing whitespace and stray bullet symbols while preserving offsets."""
    strip_chars = " \t\n\r•●▪■◦-–—|,;:"
    while start < end and text[start] in strip_chars:
        start += 1
    while end > start and text[end - 1] in strip_chars:
        end -= 1
    return start, end


def _is_noisy_skill(span_text: str) -> bool:
    """Detect structural SKILL annotation artifacts from noisy auto-taggers."""
    norm = " ".join(span_text.split())
    if not norm:
        return True
    if _PURE_PUNCT_OR_NUM_RE.match(norm):
        return True
    if len(norm) > 100 or len(norm.split()) > 10:
        return True
    if _BOILERPLATE_SKILL_DUMP_RE.search(norm):
        return True
    if _EMAIL_OR_URL_RE.search(norm):
        return True
    if _SECTION_HEADER_ONLY_RE.match(norm):
        return True
    if norm.lower() in _NOISY_SKILL_GLUE_WORDS:
        return True
    return False


def resolve_overlaps(spans: List[Span]) -> Tuple[List[Span], int]:
    """Resolve overlapping spans deterministically using label priority and span compactness."""
    if len(spans) <= 1:
        return spans, 0

    # Sort by priority ascending, then shorter non-OTHER spans or earlier position
    ranked = sorted(
        spans,
        key=lambda sp: (_LABEL_PRIORITY.get(sp[2], 50), sp[0], -(sp[1] - sp[0])),
    )
    accepted: List[Span] = []
    dropped = 0
    for s, e, lbl in ranked:
        overlaps = any(not (e <= as_ or s >= ae) for as_, ae, _ in accepted)
        if overlaps:
            dropped += 1
        else:
            accepted.append((s, e, lbl))

    accepted.sort(key=lambda sp: (sp[0], sp[1]))
    return accepted, dropped


def clean_records(
    records: List[RawResumeRecord],
    allowed_labels: Set[str] | None = None,
    include_only_skill_docs: bool = False,
    max_skill_len_words: int = 10,
) -> Tuple[List[RawResumeRecord], CleaningReport]:
    """Clean, validate, and deduplicate annotations across records."""
    valid_labels = allowed_labels or set(KAGGLE_ENTITY_LABELS)
    report = CleaningReport(records_in=len(records))
    cleaned: List[RawResumeRecord] = []

    for rec in records:
        if rec.is_only_skill and not include_only_skill_docs:
            continue

        report.spans_in += len(rec.annotations)
        candidate_spans: List[Span] = []
        seen_exact: Set[Span] = set()

        for s, e, lbl in rec.annotations:
            if lbl not in valid_labels:
                report.dropped_unknown_label += 1
                continue

            ns, ne = _trim_span(rec.text, s, e)
            if ns != s or ne != e:
                report.trimmed_boundaries += 1
            if ns >= ne:
                report.dropped_empty_or_punct += 1
                continue

            span_text = rec.text[ns:ne]
            if not span_text.strip() or _PURE_PUNCT_RE.match(span_text.strip()):
                report.dropped_empty_or_punct += 1
                continue

            if lbl == "SKILL":
                if len(span_text.split()) > max_skill_len_words or _is_noisy_skill(span_text):
                    report.dropped_skill_noise += 1
                    continue

            key = (ns, ne, lbl)
            if key not in seen_exact:
                seen_exact.add(key)
                candidate_spans.append(key)

        resolved, n_overlap = resolve_overlaps(candidate_spans)
        report.dropped_overlap += n_overlap
        if not resolved:
            continue

        report.spans_out += len(resolved)
        cleaned.append(
            RawResumeRecord(
                record_id=rec.record_id,
                text=rec.text,
                annotations=resolved,
                source_tag=rec.source_tag,
                is_only_skill=rec.is_only_skill,
                metadata=dict(rec.metadata),
            )
        )

    report.records_out = len(cleaned)
    return cleaned, report


def summarize_records(records: List[RawResumeRecord]) -> Dict[str, int]:
    counts: Counter[str] = Counter()
    for r in records:
        for _, _, l in r.annotations:
            counts[l] += 1
    return dict(counts.most_common())
