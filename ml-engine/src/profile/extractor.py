"""Steps 14 & 15: Hybrid NER (GLiNER + BERT v2 + Regex) -> Rich Normalized CandidateProfile."""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional

from src.ner.bert_ner import BertResumeNER
from src.ner.gliner_ner import GlinerResumeNER
from src.ner.regex_extractors import extract_contact_and_meta
from src.profile.normalizer import (
    canonical_compact_key,
    classify_skill_bucket,
    deduplicate_preserving_order,
    degree_level_name,
    infer_degree_level,
    is_noise_skill,
    is_non_college_platform,
    normalize_degree,
    normalize_designation,
    normalize_location,
    normalize_location_entry,
    normalize_skill,
    normalize_skill_with_meta,
    split_compound_skill_span,
    split_spoken_languages,
)
from src.profile.pdf_extractor import extract_text_from_file


_CLUB_CUE_RE = re.compile(r"\b(club|society|chapter|cell|association|committee|council|team|edci)\b", re.IGNORECASE)
_AWARD_CUE_RE = re.compile(r"\b(1st|2nd|3rd|winner|rank|position|finalist|award|hackathon|scholarship|medal)\b", re.IGNORECASE)
_YEAR_RE = re.compile(r"\b((?:19|20)\d{2})(?:\s*[-–—]\s*((?:19|20)\d{2}|present|current))?\b", re.IGNORECASE)
_PROJECT_SEC_RE = re.compile(r"(?:^|\n)\s*(?:personal\s+)?projects?\s*(?:\n|$)", re.IGNORECASE)
_EXPERIENCE_SEC_RE = re.compile(r"(?:^|\n)\s*(?:work\s+|professional\s+)?experience\s*(?:\n|$)", re.IGNORECASE)
_EDUCATION_SEC_RE = re.compile(r"(?:^|\n)\s*education\s*(?:\n|$)", re.IGNORECASE)


@dataclass
class CandidateProfile:
    candidate_id: str
    filename: str
    name: str
    emails: List[str] = field(default_factory=list)
    phones: List[str] = field(default_factory=list)
    links: List[str] = field(default_factory=list)
    skills: List[str] = field(default_factory=list)
    designations: List[str] = field(default_factory=list)
    companies: List[str] = field(default_factory=list)
    organizations: List[str] = field(default_factory=list)
    degrees: List[str] = field(default_factory=list)
    specializations: List[str] = field(default_factory=list)
    colleges: List[str] = field(default_factory=list)
    education_level: int = 0
    education_level_label: str = "Unspecified"
    locations: List[str] = field(default_factory=list)
    certifications: List[str] = field(default_factory=list)
    languages: List[str] = field(default_factory=list)
    projects: List[str] = field(default_factory=list)
    achievements: List[str] = field(default_factory=list)
    years_of_experience: Optional[float] = None
    experience_mentions: List[str] = field(default_factory=list)
    ner_backend: str = "hybrid"
    normalized_profile: Dict[str, Any] = field(default_factory=dict)
    normalization_stats: Dict[str, Any] = field(default_factory=dict)
    raw_entities: List[Dict[str, Any]] = field(default_factory=list)
    raw_text: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)

    def to_normalized_dict(self) -> Dict[str, Any]:
        return {
            "normalized_profile": self.normalized_profile,
            "normalization_stats": self.normalization_stats,
        }


class HybridResumeNER:
    """Combines GLiNER + Regex (clean zero-shot boundaries) with fine-tuned BERT v2 (domain recall)."""

    def __init__(
        self,
        gliner_model: str = "urchade/gliner_small-v2.1",
        bert_model_dir: str | Path = "models/bert_resume_ner_v2",
    ):
        self.gliner = GlinerResumeNER(model_name=gliner_model, threshold=0.28)
        bert_path = Path(bert_model_dir)
        has_bert_weights = bert_path.exists() and (
            (bert_path / "model.safetensors").exists() or (bert_path / "pytorch_model.bin").exists()
        )
        self.bert = BertResumeNER(model_dir=bert_path) if has_bert_weights else None

    def predict_entities(self, text: str) -> List[Dict[str, object]]:
        merged: List[Dict[str, object]] = list(self.gliner.predict_entities(text, map_to_kaggle=False))
        if self.bert is None:
            merged.sort(key=lambda x: int(x["start"]))
            return merged

        b_ents = self.bert.predict_entities(text, conf_threshold=0.50)
        seen_spans = {(int(e["start"]), int(e["end"]), str(e["label"])) for e in merged}
        for be in b_ents:
            lbl = str(be["label"]).upper()
            if lbl not in {"PERSON", "SKILL", "DESIGNATION", "CERTIFICATION", "LANGUAGE"}:
                continue
            s1, e1 = int(be["start"]), int(be["end"])
            if (s1, e1, lbl) in seen_spans:
                continue
            overlaps_existing = any(
                not (e1 <= int(m["start"]) or s1 >= int(m["end"]))
                for m in merged
            )
            if not overlaps_existing:
                merged.append(be)
                seen_spans.add((s1, e1, lbl))

        merged.sort(key=lambda x: int(x["start"]))
        return merged


def build_ner_engine(backend: str = "hybrid"):
    b = backend.lower()
    if b == "hybrid":
        return HybridResumeNER()
    if b == "gliner":
        return GlinerResumeNER(model_name="urchade/gliner_small-v2.1", threshold=0.28)
    if b == "bert":
        return BertResumeNER(model_dir="models/bert_resume_ner_v2")
    raise ValueError(f"Unsupported backend={backend!r}. Use 'hybrid', 'gliner', or 'bert'.")


def _guess_name_fallback(text: str, spans: List[Dict[str, Any]]) -> str:
    person_spans = [
        s for s in spans if s["label"] == "PERSON" and 2 <= len(s["text"].split()) <= 4
    ]
    if person_spans:
        person_spans.sort(key=lambda s: int(s["start"]))
        for sp in person_spans:
            cand = sp["text"].strip()
            if not re.search(r"\d|@|http|university|college|institute|school|ltd|inc|pvt", cand, re.I):
                return cand.title() if cand.isupper() else cand
        top = person_spans[0]["text"].strip()
        return top.title() if top.isupper() else top

    for line in text.splitlines()[:8]:
        left_col = re.split(r"\s{2,}|\||\t", line.strip())[0].strip()
        if 2 <= len(left_col.split()) <= 4 and re.match(r"^[A-Za-z][A-Za-z .'-]+$", left_col):
            if not re.search(r"resume|curriculum|vitae|profile|summary|experience|skills|reg\s*no", left_col, re.I):
                return left_col.title() if left_col.isupper() else left_col
    return "Unknown Candidate"


def _section_range(text: str, start_re: re.Pattern) -> tuple[int, int] | None:
    m = start_re.search(text)
    if not m:
        return None
    sec_start = m.end()
    next_m = re.search(
        r"\n\s*(?:Education|Personal\s+Projects|Projects|Technical\s+Skills|Area\s+of\s+Interest|"
        r"Achievements|Positions\s+of\s+Responsibility|Work\s+Experience|Experience|Certifications)\s*(?:\n|$)",
        text[sec_start:],
        re.IGNORECASE,
    )
    sec_end = sec_start + next_m.start() if next_m else len(text)
    return sec_start, sec_end


def _extract_education_entries(
    text: str,
    colleges: List[str],
    degrees: List[str],
    specializations: List[str],
) -> List[Dict[str, Any]]:
    """Pair institutions with nearby degrees, specializations, and graduation years."""
    edu_span = _section_range(text, _EDUCATION_SEC_RE)
    search_text = text[edu_span[0] : edu_span[1]] if edu_span else text[:2500]
    lines = [ln.strip() for ln in search_text.splitlines() if ln.strip()]

    entries: List[Dict[str, Any]] = []
    seen_inst = set()

    for idx, line in enumerate(lines):
        matched_inst = next((c for c in colleges if c.lower() in line.lower()), None)
        if not matched_inst:
            continue
        key = canonical_compact_key(matched_inst)
        if key in seen_inst:
            continue
        seen_inst.add(key)

        block = " ".join(lines[idx : min(len(lines), idx + 3)])
        deg_match = next((d for d in degrees if d.lower() in block.lower()), None)
        spec_match = next((s for s in specializations if s.lower() in block.lower()), None)

        grad_year = None
        ym = _YEAR_RE.search(block)
        if ym:
            grad_year = int(ym.group(2)) if ym.group(2) and ym.group(2).isdigit() else int(ym.group(1))

        entries.append({
            "degree": normalize_degree(deg_match) if deg_match else None,
            "specialization": spec_match,
            "institution": matched_inst,
            "graduation_year": grad_year,
            "original_degree": deg_match,
        })

    if not entries and (colleges or degrees):
        entries.append({
            "degree": normalize_degree(degrees[0]) if degrees else None,
            "specialization": specializations[0] if specializations else None,
            "institution": colleges[0] if colleges else None,
            "graduation_year": None,
            "original_degree": degrees[0] if degrees else None,
        })
    return entries


def _extract_bullet_titles(text: str, section_re: re.Pattern) -> List[str]:
    rng = _section_range(text, section_re)
    if not rng:
        return []
    sec_text = text[rng[0] : rng[1]]
    titles: List[str] = []
    for line in sec_text.splitlines():
        stripped = line.strip()
        if stripped.startswith(("•", "●", "▪")):
            body = stripped.lstrip("•●▪ ").strip()
            body = re.split(r"\s{2,}|(?:\s+github\.com)|\s+—\s+", body)[0].strip()
            if 2 <= len(body) <= 90:
                titles.append(body)
    return deduplicate_preserving_order(titles)


def build_candidate_profile(
    text: str,
    ner_engine,
    candidate_id: str = "cand_1",
    filename: str = "resume.txt",
    backend_name: str = "hybrid",
) -> CandidateProfile:
    """Run NER + regex extraction and build both flat and rich normalized CandidateProfile."""
    entities = ner_engine.predict_entities(text)
    regex_meta = extract_contact_and_meta(text)

    proj_range = _section_range(text, _PROJECT_SEC_RE)
    exp_range = _section_range(text, _EXPERIENCE_SEC_RE)
    links_lower = [lnk.lower() for lnk in regex_meta["links"]]

    raw_skill_pairs: List[tuple[str, str]] = []
    designations_raw: List[str] = []
    companies_raw: List[str] = []
    orgs_raw: List[str] = []
    degrees_raw: List[str] = []
    specs_raw: List[str] = []
    colleges_raw: List[str] = []
    locations_raw: List[str] = []
    certs_raw: List[str] = []
    langs_raw: List[str] = []
    projects_raw: List[str] = _extract_bullet_titles(text, _PROJECT_SEC_RE)
    achievements_raw: List[str] = _extract_bullet_titles(
        text, re.compile(r"(?:^|\n)\s*achievements?\s*(?:\n|$)", re.IGNORECASE)
    )
    exp_mentions_raw: List[str] = []

    for ent in entities:
        lbl = str(ent["label"]).upper()
        val = str(ent["text"]).strip()
        pos = int(ent["start"])
        if not val:
            continue

        if lbl == "PROJECT":
            if len(val.split()) <= 8:
                projects_raw.append(val)
        elif lbl == "ACHIEVEMENT":
            achievements_raw.append(val)
        elif lbl == "ORGANIZATION":
            if not is_non_college_platform(val):
                orgs_raw.append(val)
        elif lbl in {"SKILL", "SKILL_TECH", "SKILL_LANG", "SKILL_TOOL", "SKILL_DB", "EXPERTISE"}:
            # Skip URL path fragments accidentally extracted from GitHub/LinkedIn links
            if any(val.lower() in lnk for lnk in links_lower if len(val) >= 4):
                continue
            for item in split_compound_skill_span(val):
                if is_noise_skill(item):
                    continue
                raw_skill_pairs.append((item, lbl))
        elif lbl == "DESIGNATION":
            if _AWARD_CUE_RE.search(val):
                achievements_raw.append(val)
            else:
                designations_raw.append(normalize_designation(val))
        elif lbl == "COMPANY":
            if is_non_college_platform(val):
                continue
            if _CLUB_CUE_RE.search(val) or re.match(r"^(?:IIT|NIT|IIIT|MNNIT|BITS|VIT)\b", val, re.I):
                if re.match(r"^(?:IIT|NIT|IIIT|MNNIT|BITS|VIT)\b", val, re.I):
                    colleges_raw.append(val)
                else:
                    orgs_raw.append(val)
            elif exp_range and exp_range[0] <= pos <= exp_range[1]:
                companies_raw.append(val)
            elif proj_range and proj_range[0] <= pos <= proj_range[1]:
                continue
            elif exp_range is None:
                # Only keep as company if outside project/achievement blocks
                if not (_PROJECT_SEC_RE.search(text[:pos]) and not _EXPERIENCE_SEC_RE.search(text[:pos])):
                    companies_raw.append(val)
        elif lbl in {"DEGREE", "EDUCATION"}:
            degrees_raw.append(normalize_degree(val))
        elif lbl == "SPECIALIZATION":
            if infer_degree_level([val]) >= 1:
                degrees_raw.append(normalize_degree(val))
            else:
                specs_raw.append(val)
        elif lbl == "COLLEGE":
            if is_non_college_platform(val):
                continue
            if _CLUB_CUE_RE.search(val):
                orgs_raw.append(val)
            else:
                colleges_raw.append(val)
        elif lbl == "LOCATION":
            locations_raw.append(normalize_location(val))
        elif lbl == "CERTIFICATION":
            certs_raw.append(val)
        elif lbl == "LANGUAGE":
            langs_raw.extend(split_spoken_languages(val))
        elif lbl == "EXPERIENCE":
            exp_mentions_raw.append(val)

    # Filter out any project title or specialization accidentally tagged as a skill
    proj_keys = {canonical_compact_key(p) for p in projects_raw}
    dedup_skills_seen = set()
    bucketed_skills: Dict[str, List[Dict[str, Any]]] = {
        "technical": [],
        "programming_languages": [],
        "frameworks_and_tools": [],
        "databases_and_cloud": [],
    }
    all_skills: List[str] = []
    input_skills_count = 0
    canonical_count = 0
    semantic_count = 0
    retained_count = 0

    for raw_item, src_lbl in raw_skill_pairs:
        key_raw = canonical_compact_key(raw_item)
        if not key_raw or key_raw in proj_keys:
            continue
        input_skills_count += 1
        meta = normalize_skill_with_meta(raw_item)
        norm_val = str(meta["normalized"])
        norm_key = canonical_compact_key(norm_val)
        if not norm_key or norm_key in dedup_skills_seen or norm_key in proj_keys:
            continue
        dedup_skills_seen.add(norm_key)

        if meta["method"] == "canonical_mapping":
            canonical_count += 1
        elif meta["method"] == "semantic_embedding":
            semantic_count += 1
        else:
            retained_count += 1

        bucket = classify_skill_bucket(norm_val, src_lbl)
        bucketed_skills[bucket].append(meta)
        all_skills.append(norm_val)

    degrees = deduplicate_preserving_order(degrees_raw)
    specs = deduplicate_preserving_order(specs_raw)
    colleges = deduplicate_preserving_order(colleges_raw)
    edu_level = infer_degree_level(degrees + colleges + [text[:2000]])
    edu_entries = _extract_education_entries(text, colleges, degrees, specs)

    locations_dedup = deduplicate_preserving_order(locations_raw)
    loc_entries = [normalize_location_entry(l) for l in locations_dedup]

    companies = deduplicate_preserving_order(companies_raw)
    designations = deduplicate_preserving_order(designations_raw)
    organizations = deduplicate_preserving_order(orgs_raw)
    projects = deduplicate_preserving_order(projects_raw)
    achievements = deduplicate_preserving_order(achievements_raw)
    spoken_langs = deduplicate_preserving_order(langs_raw)
    certs = deduplicate_preserving_order(certs_raw)

    exp_est = regex_meta["experience_estimate"]
    # Don't count Education graduation range (e.g. 2025-2029) as work experience unless Work Experience section exists
    yoe_years = exp_est["years"] if (exp_range is not None or exp_est["explicit_mentions"]) else None
    exp_mentions = deduplicate_preserving_order(
        list(exp_est["explicit_mentions"]) + exp_mentions_raw
    )

    exp_entries = []
    if companies or designations:
        for idx, comp in enumerate(companies):
            des = designations[idx] if idx < len(designations) else (designations[0] if designations else None)
            exp_entries.append({
                "company": comp,
                "designation": des,
                "original_designation": des,
                "start_date": None,
                "end_date": None,
                "is_current": False,
                "duration_years": yoe_years,
                "employment_type": "Full-time",
            })

    emails = list(regex_meta["emails"])
    if not emails:
        emails = deduplicate_preserving_order(
            e["text"] for e in entities if e["label"] == "EMAIL"
        )
    phones = list(regex_meta["phones"])
    links = list(regex_meta["links"])
    cand_name = _guess_name_fallback(text, entities)

    normalized_profile = {
        "source_file": filename,
        "personal_info": {
            "name": cand_name,
            "email": emails[0] if emails else None,
            "emails": emails,
            "phone": phones[0] if phones else None,
            "links": links,
            "locations": loc_entries,
        },
        "education": {
            "entries": edu_entries,
            "degrees": degrees,
            "specializations": specs,
            "institutions": colleges,
            "education_level": edu_level,
            "education_level_label": degree_level_name(edu_level),
            "graduation_years": sorted(
                {e["graduation_year"] for e in edu_entries if e["graduation_year"] is not None},
                reverse=True,
            ),
        },
        "skills": {
            "technical": bucketed_skills["technical"],
            "programming_languages": bucketed_skills["programming_languages"],
            "frameworks_and_tools": bucketed_skills["frameworks_and_tools"],
            "databases_and_cloud": bucketed_skills["databases_and_cloud"],
            "spoken_languages": spoken_langs,
            "all_skills": all_skills,
        },
        "experience": {
            "entries": exp_entries,
            "designations": designations,
            "companies": companies,
            "total_experience_years": yoe_years,
        },
        "projects": projects,
        "certifications": certs,
        "organizations": organizations,
        "achievements": achievements,
    }

    normalization_stats = {
        "input_skills_count": input_skills_count,
        "output_skills_count": len(all_skills),
        "canonical_mapping_count": canonical_count,
        "semantic_embedding_count": semantic_count,
        "uncertain_count": 0,
        "retained_count": retained_count,
        "duplicates_removed": max(0, input_skills_count - len(all_skills)),
        "education_entries_normalized": len(edu_entries),
        "experience_entries_normalized": len(exp_entries),
        "certifications_normalized": len(certs),
        "locations_normalized": len(loc_entries),
    }

    return CandidateProfile(
        candidate_id=candidate_id,
        filename=filename,
        name=cand_name,
        emails=emails,
        phones=phones,
        links=links,
        skills=all_skills,
        designations=designations,
        companies=companies,
        organizations=organizations,
        degrees=degrees,
        specializations=specs,
        colleges=colleges,
        education_level=edu_level,
        education_level_label=degree_level_name(edu_level),
        locations=locations_dedup,
        certifications=certs,
        languages=spoken_langs,
        projects=projects,
        achievements=achievements,
        years_of_experience=yoe_years,
        experience_mentions=exp_mentions,
        ner_backend=backend_name,
        normalized_profile=normalized_profile,
        normalization_stats=normalization_stats,
        raw_entities=entities,
        raw_text=text,
    )


def extract_profile_from_file(
    file_path: str | Path,
    ner_engine,
    candidate_id: str | None = None,
    backend_name: str = "hybrid",
) -> CandidateProfile:
    extracted = extract_text_from_file(file_path)
    cid = candidate_id or Path(file_path).stem
    return build_candidate_profile(
        text=extracted["text"],
        ner_engine=ner_engine,
        candidate_id=cid,
        filename=extracted["filename"],
        backend_name=backend_name,
    )
