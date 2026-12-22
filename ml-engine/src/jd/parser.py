"""Zero-shot Job Description (JD) Parser powered by GLiNER 2.5 (fastino/gliner2.5-base-v1)."""

from __future__ import annotations

import logging
import re
from functools import lru_cache
from pathlib import Path
from typing import Any, Optional

from src.jd.models import (
    ExperienceRequirement,
    JobDescriptionProfile,
    LocationInfo,
    SkillsRequirement,
)
from src.profile.normalizer import (
    deduplicate_preserving_order,
    degree_level_name,
    infer_degree_level,
    normalize_designation,
    normalize_location,
    normalize_skill,
)
from src.profile.pdf_extractor import extract_text_from_file

logger = logging.getLogger(__name__)

DEFAULT_MODEL_ID = "fastino/gliner2.5-base-v1"

JD_ENTITY_SCHEMA: dict[str, str] = {
    "JOB_TITLE": "Job designation, role title, or position being hired for",
    "COMPANY": "Name of the hiring company or organization",
    "REQUIRED_SKILL": (
        "Mandatory or required technical skill, tool, technology, software, "
        "domain expertise, or soft skill explicitly needed for the job"
    ),
    "PREFERRED_SKILL": (
        "Optional, preferred, bonus, or nice-to-have skill, tool, or technology"
    ),
    "SKILL": (
        "Specific technical skill, tool, technology, methodology, domain skill, "
        "or soft skill required or preferred for the role"
    ),
    "EXPERIENCE": (
        "Required years of work experience or seniority level "
        "(such as 2-5 years, 3+ years, Entry-level, Mid-level, Senior)"
    ),
    "EDUCATION": "Required academic degree, qualification, or field of study",
    "CERTIFICATION": "Required or preferred professional certification, license, or credential",
    "RESPONSIBILITY": "Main job duty, core task, or day-to-day responsibility",
    "LOCATION": "Job location such as city, state, country, or work mode (remote, hybrid, on-site)",
    "EMPLOYMENT_TYPE": "Employment type such as full-time, part-time, internship, or contract",
    "SALARY": "Salary range, compensation package, pay rate, or stipend if mentioned",
}

_STRONG_PREFERRED_CUES_RE = re.compile(
    r"\b(?:preferred|nice[\s-]to[\s-]have|good[\s-]to[\s-]have|"
    r"added\s+advantage|advantageous|optional|desirable|beneficial|"
    r"would\s+be\s+a\s+plus|is\s+a\s+plus|is\s+a\s+bonus|bonus\s+if)\b",
    re.IGNORECASE,
)
_STRONG_REQUIRED_CUES_RE = re.compile(
    r"\b(?:must\s+have|must\s+know|required|mandatory|essential|minimum|"
    r"need(?:s)?\s+to\s+have|strong\s+(?:knowledge|experience|proficiency)|"
    r"proficient\s+in|hands[\s-]on\s+experience|expertise\s+in|"
    r"solid\s+understanding)\b",
    re.IGNORECASE,
)
_WEAK_PREFERRED_CUES_RE = re.compile(
    r"\b(?:familiarity\s+with|exposure\s+to|plus|bonus)\b",
    re.IGNORECASE,
)
_PREFERRED_HEADING_RE = re.compile(
    r"(?:preferred|nice[\s-]to[\s-]have|good[\s-]to[\s-]have|bonus|desired|optional|plus)\b",
    re.IGNORECASE,
)
_REQUIRED_HEADING_RE = re.compile(
    r"(?:required|requirements|must[\s-]have|qualifications|"
    r"minimum\s+qualifications|essential|core\s+skills|skills|basic\s+qualifications)\b",
    re.IGNORECASE,
)
_WORK_MODE_RE = re.compile(r"\b(remote|hybrid|on[\s-]?site|onsite)\b", re.IGNORECASE)
_EXP_RANGE_RE = re.compile(
    r"(?P<min>\d+(?:\.\d+)?)\s*(?:-|–|—|to)\s*(?P<max>\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\b",
    re.IGNORECASE,
)
_EXP_SINGLE_RE = re.compile(
    r"(?:at\s+least|minimum(?:\s+of)?|min\.?)?\s*(?P<min>\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\b",
    re.IGNORECASE,
)
_EXP_PHRASE_RE = re.compile(
    r"\b\d+(?:\.\d+)?(?:\s*(?:-|–|—|to)\s*\d+(?:\.\d+)?)?\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?experience\b",
    re.IGNORECASE,
)
_SALARY_RE = re.compile(
    r"(?:(?:\$|USD|INR|Rs\.?|₹|EUR|€|GBP|£)\s*\d[\d,]*(?:\.\d+)?\s*(?:k|K|M|m|LPA|lpa|lakhs?|crores?)?"
    r"(?:\s*(?:-|–|—|to)\s*(?:\$|USD|INR|Rs\.?|₹|EUR|€|GBP|£)?\s*\d[\d,]*(?:\.\d+)?\s*(?:k|K|M|m|LPA|lpa|lakhs?|crores?)?)?"
    r"(?:\s*(?:per\s+(?:annum|year|month|hour)|/\s*(?:yr|year|month|hr)|p\.a\.))?)",
    re.IGNORECASE,
)
_RESP_HEADING_RE = re.compile(
    r"^(?:key\s+)?(?:responsibilities|duties|core\s+duties|what\s+you(?:'ll|\s+will)\s+do|"
    r"role\s+overview|job\s+duties|your\s+impact)\s*:?$",
    re.IGNORECASE,
)
_ANY_HEADING_RE = re.compile(r"^[A-Z][A-Za-z\s/&,-]{2,45}:?$")
_SKILL_PREFIX_RE = re.compile(
    r"^(?:(?:strong|solid|good|working|hands[\s-]on|basic|deep)\s+)?"
    r"(?:(?:knowledge|understanding|proficiency|experience|familiarity|exposure|ability)\s+"
    r"(?:of|in|with|to)\s+|strong\s+)",
    re.IGNORECASE,
)
_SKILL_SUFFIX_RE = re.compile(r"\s+(?:basics|status|exposure)$", re.IGNORECASE)
_DEGREE_ABBREV_RE = re.compile(
    r"^(?:b\.?tech|m\.?tech|b\.?e\.?|m\.?e\.?|b\.?s\.|m\.?s\.|b\.?sc|m\.?sc|"
    r"llb|llm|bba|mba|bca|mca|bsn|msn|ph\.?d|bachelor'?s|master'?s|diploma)\b",
    re.IGNORECASE,
)
_CERT_CUE_RE = re.compile(
    r"\b(?:certification|certified|certificate|license|licensed|charterholder|chartered|cfa)\b",
    re.IGNORECASE,
)
_RESP_CLAUSE_CUE_RE = re.compile(
    r"\b(?:you\s+will|responsibilities|duties|collaborate\s+with|communicate\s+insights|"
    r"draft\s+regulatory|conduct\s+.*audits|maintain\s+accurate|monitor\s+critically)\b",
    re.IGNORECASE,
)


def _clean_text(text: str) -> str:
    text = text.replace("\x00", " ").replace("\u00a0", " ")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _normalize_skill_phrase(text: str) -> str:
    cleaned = re.sub(r"\s+", " ", text).strip(" \t\r\n,;:|•-*")
    for _ in range(2):
        cleaned = _SKILL_PREFIX_RE.sub("", cleaned).strip(" \t\r\n,;:|•-*")
    cleaned = _SKILL_SUFFIX_RE.sub("", cleaned).strip(" \t\r\n,;:|•-*")
    return normalize_skill(cleaned)


def _normalize_span_items(raw_items: Any) -> list[dict[str, Any]]:
    if not raw_items:
        return []
    normalized: list[dict[str, Any]] = []
    for item in raw_items:
        if isinstance(item, str):
            val = item.strip()
            if val:
                normalized.append({"text": val, "start": None, "end": None, "confidence": 1.0})
        elif isinstance(item, dict):
            text = str(item.get("text", "")).strip()
            if not text:
                continue
            normalized.append({
                "text": text,
                "start": item.get("start"),
                "end": item.get("end"),
                "confidence": float(item.get("confidence", item.get("score", 1.0))),
            })
    return normalized


def _resolve_span_offsets(text: str, item: dict[str, Any]) -> tuple[Optional[int], Optional[int]]:
    start, end = item.get("start"), item.get("end")
    if start is not None and end is not None:
        return int(start), int(end)
    match = re.search(re.escape(item["text"]), text, re.IGNORECASE)
    if match:
        return match.start(), match.end()
    return None, None


def _find_sentence_bounds(text: str, start: int, end: int) -> str:
    left = max(text.rfind("\n", 0, start), text.rfind(".", 0, start))
    right_nl = text.find("\n", end)
    right_dot = text.find(".", end)
    candidates = [p for p in (right_nl, right_dot) if p != -1]
    right = min(candidates) if candidates else len(text)
    return text[left + 1 : right].strip()


def _find_nearest_heading(text: str, start: int) -> str:
    prefix_lines = text[:start].splitlines()
    for line in reversed(prefix_lines):
        stripped = line.strip(" \t•-*:")
        if not stripped:
            continue
        if len(stripped.split()) <= 6 and (
            line.strip().endswith(":")
            or _PREFERRED_HEADING_RE.search(stripped)
            or _REQUIRED_HEADING_RE.search(stripped)
            or _RESP_HEADING_RE.match(line.strip())
        ):
            return stripped
    return ""


def _spans_overlap(a_start: int, a_end: int, b_start: int, b_end: int) -> bool:
    return max(a_start, b_start) < min(a_end, b_end)


def _parse_experience(
    jd_text: str,
    exp_items: list[dict[str, Any]],
    job_title: Optional[str],
    employment_type: Optional[str],
) -> ExperienceRequirement:
    search_pool = " ".join(i["text"] for i in exp_items) + "\n" + jd_text
    min_years: Optional[float | int] = None
    max_years: Optional[float | int] = None

    range_match = _EXP_RANGE_RE.search(search_pool)
    if range_match:
        lo, hi = float(range_match.group("min")), float(range_match.group("max"))
        min_years = int(lo) if lo.is_integer() else lo
        max_years = int(hi) if hi.is_integer() else hi
    else:
        single_match = _EXP_SINGLE_RE.search(search_pool)
        if single_match:
            lo = float(single_match.group("min"))
            min_years = int(lo) if lo.is_integer() else lo

    primary_exp_texts: list[str] = []
    for item in exp_items:
        start, end = _resolve_span_offsets(jd_text, item)
        if start is not None and end is not None:
            sent = _find_sentence_bounds(jd_text, start, end)
            heading = _find_nearest_heading(jd_text, start)
            if _STRONG_PREFERRED_CUES_RE.search(sent) or _PREFERRED_HEADING_RE.search(heading):
                continue
        primary_exp_texts.append(item["text"])

    level: Optional[str] = None
    if re.search(r"\bintern(?:ship)?\b", f"{job_title or ''} {employment_type or ''}", re.IGNORECASE):
        level = "Intern"

    priority_sources = [job_title or "", employment_type or "", " ".join(primary_exp_texts)]
    level_patterns = [
        ("Entry-level", r"\b(?:entry[\s-]?level|fresher|graduate|junior|jr\.?)\b"),
        ("Lead / Principal", r"\b(?:principal|staff|lead|architect)\b"),
        ("Senior", r"\b(?:senior|sr\.?)\b"),
        ("Mid-level", r"\b(?:mid[\s-]?level|intermediate)\b"),
    ]
    if level is None:
        for source_text in priority_sources:
            if not source_text:
                continue
            for label, pat in level_patterns:
                if re.search(pat, source_text, re.IGNORECASE):
                    level = label
                    break
            if level is not None:
                break

    if level is None and min_years is not None:
        if min_years <= 1:
            level = "Entry-level"
        elif min_years < 5:
            level = "Mid-level"
        else:
            level = "Senior"

    return ExperienceRequirement(
        minimum_years=min_years,
        maximum_years=max_years,
        experience_level=level,
    )


def _parse_location(jd_text: str, loc_items: list[dict[str, Any]]) -> LocationInfo:
    work_mode: Optional[str] = None
    cities: list[str] = []

    for item in loc_items:
        val = item["text"].strip()
        mode_m = _WORK_MODE_RE.search(val)
        if mode_m and work_mode is None:
            raw_mode = mode_m.group(1).lower().replace("-", "").replace(" ", "")
            work_mode = {"remote": "Remote", "hybrid": "Hybrid", "onsite": "On-site"}.get(raw_mode)
            cleaned_city = _WORK_MODE_RE.sub("", val).strip(" \t,;|()/-")
            if cleaned_city:
                cities.append(normalize_location(cleaned_city))
        else:
            cities.append(normalize_location(val))

    if work_mode is None:
        header_mode = _WORK_MODE_RE.search(jd_text[:800])
        if header_mode:
            raw_mode = header_mode.group(1).lower().replace("-", "").replace(" ", "")
            work_mode = {"remote": "Remote", "hybrid": "Hybrid", "onsite": "On-site"}.get(raw_mode)

    deduped_cities = deduplicate_preserving_order(cities)
    return LocationInfo(city=deduped_cities[0] if deduped_cities else None, work_mode=work_mode)


def _extract_responsibilities_from_section(jd_text: str) -> list[str]:
    lines = jd_text.splitlines()
    in_section = False
    collected: list[str] = []
    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue
        if _RESP_HEADING_RE.match(stripped):
            in_section = True
            continue
        if in_section:
            if (stripped.endswith(":") and len(stripped.split()) <= 5) or (
                not stripped.startswith(("-", "•", "*"))
                and _ANY_HEADING_RE.match(stripped)
                and len(stripped.split()) <= 4
            ):
                break
            cleaned = stripped.lstrip("-•*0123456789.) ").strip()
            if len(cleaned.split()) >= 3:
                collected.append(cleaned)
    return deduplicate_preserving_order(collected)


class JobDescriptionParser:
    """Zero-shot Job Description parser using GLiNER 2.5 (fastino/gliner2.5-base-v1)."""

    def __init__(
        self,
        model_id: str = DEFAULT_MODEL_ID,
        threshold: float = 0.40,
        device: Optional[str] = None,
    ) -> None:
        self.model_id = model_id
        self.threshold = threshold
        self.device = device
        self._extractor = None

    def load_model(self) -> None:
        if self._extractor is not None:
            return
        import torch
        from gliner2 import AutoExtractor

        chosen = self.device or ("cuda" if torch.cuda.is_available() else "cpu")
        self.device = chosen
        try:
            self._extractor = AutoExtractor.from_pretrained(self.model_id, local_files_only=True)
        except Exception:
            self._extractor = AutoExtractor.from_pretrained(self.model_id)
        if hasattr(self._extractor, "to"):
            self._extractor = self._extractor.to(chosen)
        if hasattr(self._extractor, "eval"):
            self._extractor.eval()

    def _extract_raw_entities(self, jd_text: str) -> dict[str, list[dict[str, Any]]]:
        self.load_model()
        assert self._extractor is not None

        if len(jd_text.split()) > 350 and hasattr(self._extractor, "extract_entities_long"):
            raw = self._extractor.extract_entities_long(
                jd_text, JD_ENTITY_SCHEMA, threshold=self.threshold,
                include_confidence=True, include_spans=True,
            )
        else:
            raw = self._extractor.extract_entities(
                jd_text, JD_ENTITY_SCHEMA, threshold=self.threshold,
                include_confidence=True, include_spans=True,
            )

        entities_block = raw.get("entities", raw) if isinstance(raw, dict) else {}
        return {
            label: _normalize_span_items(entities_block.get(label, []))
            for label in JD_ENTITY_SCHEMA
        }

    def _batch_classify_ambiguous_sentences(self, sentences: list[str]) -> dict[str, str]:
        if not sentences or self._extractor is None or not hasattr(self._extractor, "batch_classify_text"):
            return {}
        unique_sents = list(dict.fromkeys(s for s in sentences if s.strip()))
        if not unique_sents:
            return {}
        try:
            outputs = self._extractor.batch_classify_text(
                unique_sents,
                {"requirement_priority": ["mandatory_requirement", "preferred_or_optional"]},
                batch_size=8,
                threshold=0.35,
            )
            mapping: dict[str, str] = {}
            for sent, out in zip(unique_sents, outputs):
                label = out.get("requirement_priority") if isinstance(out, dict) else None
                if isinstance(label, list) and label:
                    label = label[0]
                if label == "preferred_or_optional":
                    mapping[sent] = "preferred"
                elif label == "mandatory_requirement":
                    mapping[sent] = "required"
            return mapping
        except Exception:
            return {}

    def _classify_skills_with_context(
        self,
        cleaned_text: str,
        extracted: dict[str, list[dict[str, Any]]],
        education_set: set[str],
        certification_set: set[str],
        resp_spans: list[tuple[int, int]],
    ) -> tuple[list[str], list[str]]:
        candidates: list[dict[str, Any]] = []
        ambiguous_sentences: list[str] = []

        for label in ("REQUIRED_SKILL", "PREFERRED_SKILL", "SKILL"):
            for item in extracted[label]:
                raw_val = item["text"]
                if _EXP_PHRASE_RE.search(raw_val):
                    continue
                norm_val = _normalize_skill_phrase(raw_val)
                if not norm_val or len(norm_val) < 2:
                    continue
                low = norm_val.casefold()
                if low in education_set or _DEGREE_ABBREV_RE.match(norm_val):
                    continue
                if low in certification_set or _CERT_CUE_RE.search(norm_val):
                    continue

                start, end = _resolve_span_offsets(cleaned_text, item)
                sentence, heading = "", ""
                if start is not None and end is not None:
                    sentence = _find_sentence_bounds(cleaned_text, start, end)
                    heading = _find_nearest_heading(cleaned_text, start)

                    in_resp_span = any(_spans_overlap(start, end, rs, re_) for rs, re_ in resp_spans)
                    if in_resp_span and not (
                        _REQUIRED_HEADING_RE.search(heading)
                        or _PREFERRED_HEADING_RE.search(heading)
                        or _STRONG_REQUIRED_CUES_RE.search(sentence)
                        or _STRONG_PREFERRED_CUES_RE.search(sentence)
                    ):
                        continue
                    if _RESP_CLAUSE_CUE_RE.search(sentence) and not (
                        _REQUIRED_HEADING_RE.search(heading) or _PREFERRED_HEADING_RE.search(heading)
                    ):
                        continue

                priority: Optional[str] = None
                if sentence and _STRONG_PREFERRED_CUES_RE.search(sentence):
                    priority = "preferred"
                elif sentence and _STRONG_REQUIRED_CUES_RE.search(sentence):
                    priority = "required"
                elif heading and _PREFERRED_HEADING_RE.search(heading):
                    priority = "preferred"
                elif heading and _REQUIRED_HEADING_RE.search(heading):
                    priority = "required"
                elif sentence and _WEAK_PREFERRED_CUES_RE.search(sentence):
                    ambiguous_sentences.append(sentence)
                elif not heading and sentence:
                    ambiguous_sentences.append(sentence)

                candidates.append({
                    "norm": norm_val,
                    "default_label": label,
                    "sentence": sentence,
                    "priority": priority,
                })

        sent_cls = self._batch_classify_ambiguous_sentences(ambiguous_sentences)

        required_skills, preferred_skills = [], []
        for cand in candidates:
            priority = cand["priority"]
            if priority is None and cand["sentence"] in sent_cls:
                priority = sent_cls[cand["sentence"]]
            if priority is None:
                priority = "preferred" if cand["default_label"] == "PREFERRED_SKILL" else "required"

            if priority == "preferred":
                preferred_skills.append(cand["norm"])
            else:
                required_skills.append(cand["norm"])

        required_skills = deduplicate_preserving_order(required_skills)
        req_lower = {s.casefold() for s in required_skills}
        preferred_skills = [
            s for s in deduplicate_preserving_order(preferred_skills)
            if s.casefold() not in req_lower
        ]
        return required_skills, preferred_skills

    def parse(self, jd_text: str) -> dict[str, Any]:
        if not isinstance(jd_text, str) or not jd_text.strip():
            raise ValueError("jd_text must be a non-empty string.")

        cleaned_text = _clean_text(jd_text)
        extracted = self._extract_raw_entities(cleaned_text)

        titles = deduplicate_preserving_order(normalize_designation(i["text"]) for i in extracted["JOB_TITLE"])
        companies = deduplicate_preserving_order(i["text"] for i in extracted["COMPANY"])
        employment_types = deduplicate_preserving_order(i["text"] for i in extracted["EMPLOYMENT_TYPE"])

        job_title = titles[0] if titles else None
        company = companies[0] if companies else None
        employment_type = employment_types[0] if employment_types else None

        raw_edu = [i["text"] for i in extracted["EDUCATION"]]
        for skill_item in extracted["SKILL"] + extracted["REQUIRED_SKILL"]:
            if _DEGREE_ABBREV_RE.match(skill_item["text"].strip()):
                raw_edu.append(skill_item["text"])
        education = deduplicate_preserving_order(raw_edu)
        edu_lower = {e.casefold() for e in education}
        edu_level = infer_degree_level(education + [cleaned_text[:3000]], prefer_minimum_on_or=True)

        raw_certs = [
            _SKILL_SUFFIX_RE.sub("", i["text"]).strip()
            for i in extracted["CERTIFICATION"]
            if _CERT_CUE_RE.search(i["text"]) or i["confidence"] >= 0.6
        ]
        for skill_item in extracted["SKILL"] + extracted["REQUIRED_SKILL"] + extracted["PREFERRED_SKILL"]:
            if _CERT_CUE_RE.search(skill_item["text"]):
                raw_certs.append(_SKILL_SUFFIX_RE.sub("", skill_item["text"]).strip())
        certifications = deduplicate_preserving_order(raw_certs)
        cert_lower = {c.casefold() for c in certifications}

        gliner_resps = deduplicate_preserving_order(i["text"] for i in extracted["RESPONSIBILITY"])
        section_resps = _extract_responsibilities_from_section(cleaned_text)
        responsibilities = (
            section_resps
            if len(section_resps) >= len(gliner_resps) and section_resps
            else gliner_resps
        )

        resp_spans: list[tuple[int, int]] = []
        for item in extracted["RESPONSIBILITY"]:
            rs, re_ = _resolve_span_offsets(cleaned_text, item)
            if rs is not None and re_ is not None:
                resp_spans.append((rs, re_))

        required_skills, preferred_skills = self._classify_skills_with_context(
            cleaned_text, extracted, edu_lower, cert_lower, resp_spans
        )

        salaries = deduplicate_preserving_order(i["text"] for i in extracted["SALARY"])
        salary: Optional[str] = salaries[0] if salaries else None
        if salary is None:
            sal_match = _SALARY_RE.search(cleaned_text)
            if sal_match:
                salary = sal_match.group(0).strip()

        profile = JobDescriptionProfile(
            job_title=job_title,
            company=company,
            location=_parse_location(cleaned_text, extracted["LOCATION"]),
            employment_type=employment_type,
            experience=_parse_experience(cleaned_text, extracted["EXPERIENCE"], job_title, employment_type),
            education=education,
            education_level=edu_level,
            education_level_label=degree_level_name(edu_level),
            skills=SkillsRequirement(required=required_skills, preferred=preferred_skills),
            certifications=certifications,
            responsibilities=responsibilities,
            salary=salary,
        )
        return profile.to_dict()

    def parse_file(self, jd_path: str | Path) -> dict[str, Any]:
        """Extract JD text from PDF, DOCX, TXT, or JSON and parse into JobDescriptionProfile."""
        extracted = extract_text_from_file(jd_path)
        return self.parse(extracted["text"])


@lru_cache(maxsize=1)
def _get_default_parser() -> JobDescriptionParser:
    return JobDescriptionParser()


def parse_job_description(jd_text: str) -> dict[str, Any]:
    """Parse raw Job Description text into a validated JobDescriptionProfile dictionary."""
    return _get_default_parser().parse(jd_text)


def parse_job_description_file(jd_path: str | Path) -> dict[str, Any]:
    """Parse a Job Description file (.pdf, .docx, .txt, .json) using GLiNER 2.5."""
    return _get_default_parser().parse_file(jd_path)
