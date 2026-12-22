"""Step 17: 15-Dimensional Candidate-JD Feature Extraction & Reference Evidence."""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass, field
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np

from src.jd.models import JobDescriptionProfile
from src.matching.embedder import SEMANTIC_SKILL_THRESHOLD, SemanticEmbedder
from src.profile.normalizer import (
    canonical_compact_key,
    degree_level_name,
    infer_degree_level,
    normalize_skill,
)

FEATURE_NAMES: List[str] = [
    "req_exact_match_ratio",
    "req_hybrid_coverage",
    "req_semantic_mean_sim",
    "pref_exact_match_ratio",
    "pref_hybrid_coverage",
    "skill_precision_focus",
    "experience_ratio",
    "meets_min_experience",
    "experience_gap_norm",
    "education_level_ratio",
    "education_field_sim",
    "designation_title_sim",
    "profile_jd_semantic_sim",
    "certification_match_ratio",
    "location_compatibility",
]

assert len(FEATURE_NAMES) == 15

_SLASH_ALT_RE = re.compile(r"\s+/\s+")
_CERT_BOILERPLATE_RE = re.compile(
    r"\b(certified|certification|certificate|specialist|specialty|associate|professional|expert)\b",
    re.IGNORECASE,
)


def _strip_cert_boilerplate(text: str) -> str:
    cleaned = " ".join(_CERT_BOILERPLATE_RE.sub(" ", text).split())
    return cleaned or text.strip()


@dataclass
class MatchEvidence:
    """Requirement-by-requirement reference evidence backing the 15-D feature vector."""

    matched_required_skills: List[Dict[str, Any]] = field(default_factory=list)
    missing_required_skills: List[str] = field(default_factory=list)
    matched_preferred_skills: List[Dict[str, Any]] = field(default_factory=list)
    missing_preferred_skills: List[str] = field(default_factory=list)
    experience_ref: Dict[str, Any] = field(default_factory=dict)
    education_ref: Dict[str, Any] = field(default_factory=dict)
    designation_ref: Dict[str, Any] = field(default_factory=dict)
    certification_ref: Dict[str, Any] = field(default_factory=dict)
    location_ref: Dict[str, Any] = field(default_factory=dict)
    feature_dict: Dict[str, float] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def _split_jd_skill_alternatives(skill_text: str) -> List[str]:
    """Split explicit slash alternatives such as 'LightGBM / XGBoost' cleanly."""
    parts = [p.strip() for p in _SLASH_ALT_RE.split(skill_text.strip()) if p.strip()]
    return parts or ([skill_text.strip()] if skill_text.strip() else [])


def _coerce_candidate(candidate: Any) -> Dict[str, Any]:
    """Accept CandidateProfile, to_normalized_dict() payload, or flat dict uniformly."""
    if hasattr(candidate, "normalized_profile") and getattr(candidate, "normalized_profile"):
        np_d = dict(candidate.normalized_profile)
        skills_blk = np_d.get("skills", {})
        edu_blk = np_d.get("education", {})
        exp_blk = np_d.get("experience", {})
        pi_blk = np_d.get("personal_info", {})
        return {
            "candidate_id": getattr(candidate, "candidate_id", ""),
            "source_file": np_d.get("source_file", getattr(candidate, "filename", "")),
            "name": pi_blk.get("name", getattr(candidate, "name", "")),
            "skills": list(skills_blk.get("all_skills") or getattr(candidate, "skills", [])),
            "designations": list(exp_blk.get("designations") or getattr(candidate, "designations", [])),
            "companies": list(exp_blk.get("companies") or getattr(candidate, "companies", [])),
            "years_of_experience": exp_blk.get("total_experience_years", getattr(candidate, "years_of_experience", None)),
            "degrees": list(edu_blk.get("degrees") or getattr(candidate, "degrees", [])),
            "specializations": list(edu_blk.get("specializations") or getattr(candidate, "specializations", [])),
            "education_level": int(edu_blk.get("education_level", getattr(candidate, "education_level", 0)) or 0),
            "education_level_label": str(
                edu_blk.get("education_level_label", getattr(candidate, "education_level_label", "Unspecified"))
            ),
            "certifications": list(np_d.get("certifications") or getattr(candidate, "certifications", [])),
            "projects": list(np_d.get("projects") or getattr(candidate, "projects", [])),
            "locations": [
                loc.get("original") or loc.get("city") or ""
                for loc in pi_blk.get("locations", [])
                if isinstance(loc, dict)
            ]
            or list(getattr(candidate, "locations", [])),
        }

    if isinstance(candidate, dict) and "normalized_profile" in candidate:
        np_d = candidate["normalized_profile"]
        skills_blk = np_d.get("skills", {})
        edu_blk = np_d.get("education", {})
        exp_blk = np_d.get("experience", {})
        pi_blk = np_d.get("personal_info", {})
        degs = list(edu_blk.get("degrees") or [])
        edu_lvl = int(edu_blk.get("education_level") or infer_degree_level(degs, prefer_minimum_on_or=False))
        return {
            "candidate_id": candidate.get("candidate_id", np_d.get("source_file", "")),
            "source_file": np_d.get("source_file", ""),
            "name": pi_blk.get("name", ""),
            "skills": list(skills_blk.get("all_skills") or []),
            "designations": list(exp_blk.get("designations") or []),
            "companies": list(exp_blk.get("companies") or []),
            "years_of_experience": exp_blk.get("total_experience_years"),
            "degrees": degs,
            "specializations": list(edu_blk.get("specializations") or []),
            "education_level": edu_lvl,
            "education_level_label": str(edu_blk.get("education_level_label") or degree_level_name(edu_lvl)),
            "certifications": list(np_d.get("certifications") or []),
            "projects": list(np_d.get("projects") or []),
            "locations": [
                f"{loc.get('city', '')} {loc.get('state', '')} {loc.get('country', '')}".strip()
                for loc in pi_blk.get("locations", [])
                if isinstance(loc, dict)
            ],
        }

    if hasattr(candidate, "to_dict"):
        d = candidate.to_dict()
    elif isinstance(candidate, dict):
        d = dict(candidate)
    else:
        raise TypeError(f"Unsupported candidate object type: {type(candidate)}")

    degs = list(d.get("degrees") or [])
    edu_lvl = int(d.get("education_level") or infer_degree_level(degs, prefer_minimum_on_or=False))
    return {
        "candidate_id": str(d.get("candidate_id") or d.get("filename") or d.get("name") or ""),
        "source_file": str(d.get("filename") or d.get("source_file") or ""),
        "name": str(d.get("name") or ""),
        "skills": list(d.get("skills") or []),
        "designations": list(d.get("designations") or []),
        "companies": list(d.get("companies") or []),
        "years_of_experience": d.get("years_of_experience"),
        "degrees": degs,
        "specializations": list(d.get("specializations") or []),
        "education_level": edu_lvl,
        "education_level_label": str(d.get("education_level_label") or degree_level_name(edu_lvl)),
        "certifications": list(d.get("certifications") or []),
        "projects": list(d.get("projects") or []),
        "locations": list(d.get("locations") or []),
    }


def _coerce_jd(jd: Any) -> Dict[str, Any]:
    """Accept JobDescriptionProfile or dict uniformly."""
    if isinstance(jd, JobDescriptionProfile):
        d = jd.to_dict()
    elif isinstance(jd, dict):
        d = dict(jd)
    else:
        raise TypeError(f"Unsupported JD object type: {type(jd)}")

    edu_list = list(d.get("education") or [])
    edu_lvl = int(d.get("education_level") or infer_degree_level(edu_list, prefer_minimum_on_or=True))
    skills_blk = d.get("skills") or {}
    exp_blk = d.get("experience") or {}
    loc_blk = d.get("location") or {}
    return {
        "job_title": str(d.get("job_title") or ""),
        "company": str(d.get("company") or ""),
        "city": str(loc_blk.get("city") or "") if isinstance(loc_blk, dict) else "",
        "work_mode": str(loc_blk.get("work_mode") or "") if isinstance(loc_blk, dict) else "",
        "minimum_years": exp_blk.get("minimum_years") if isinstance(exp_blk, dict) else None,
        "maximum_years": exp_blk.get("maximum_years") if isinstance(exp_blk, dict) else None,
        "experience_level": str(exp_blk.get("experience_level") or "") if isinstance(exp_blk, dict) else "",
        "education": edu_list,
        "education_level": edu_lvl,
        "education_level_label": str(d.get("education_level_label") or degree_level_name(edu_lvl)),
        "required_skills": list(skills_blk.get("required") or []),
        "preferred_skills": list(skills_blk.get("preferred") or []),
        "certifications": list(d.get("certifications") or []),
        "responsibilities": list(d.get("responsibilities") or []),
    }


def _match_skill_list(
    jd_skills: Sequence[str],
    cand_skills: Sequence[str],
    embedder: SemanticEmbedder,
    threshold: float,
) -> Tuple[float, float, float, List[Dict[str, Any]], List[str]]:
    """Match JD skill targets against candidate skills via canonical exact + dense semantic similarity."""
    if not jd_skills:
        return 1.0, 1.0, 1.0, [], []
    if not cand_skills:
        return 0.0, 0.0, 0.0, [], list(jd_skills)

    cand_norm = [normalize_skill(s) for s in cand_skills]
    cand_keys = [canonical_compact_key(s) for s in cand_norm]

    # Pre-flatten all JD skill alternatives so embedder encodes in one batch.
    alts_per_jd: List[List[str]] = [_split_jd_skill_alternatives(js) for js in jd_skills]
    flat_alts = [normalize_skill(a) for alts in alts_per_jd for a in alts]
    sim_mat = embedder.cosine_matrix(flat_alts, cand_norm, max_length=64) if flat_alts else np.zeros((0, len(cand_norm)))

    matched: List[Dict[str, Any]] = []
    missing: List[str] = []
    exact_hits = 0
    hybrid_hits = 0
    best_sims: List[float] = []

    flat_idx = 0
    for jd_raw, alts in zip(jd_skills, alts_per_jd):
        best_exact_cand: Optional[str] = None
        best_sem_cand: Optional[str] = None
        best_sem_score = 0.0

        for alt in alts:
            alt_norm = normalize_skill(alt)
            alt_key = canonical_compact_key(alt_norm)
            row_sims = sim_mat[flat_idx]
            flat_idx += 1

            # 1. Exact canonical match
            for c_orig, c_key in zip(cand_skills, cand_keys):
                if alt_key and alt_key == c_key:
                    best_exact_cand = c_orig
                    best_sem_score = 1.0
                    break
            if best_exact_cand is not None:
                break

            # 2. Best dense semantic match
            top_j = int(np.argmax(row_sims))
            top_val = float(row_sims[top_j])
            if top_val > best_sem_score:
                best_sem_score = top_val
                best_sem_cand = cand_skills[top_j]

        if best_exact_cand is not None:
            exact_hits += 1
            hybrid_hits += 1
            best_sims.append(1.0)
            matched.append(
                {
                    "jd_skill": jd_raw,
                    "resume_skill": best_exact_cand,
                    "method": "exact",
                    "similarity": 1.0,
                }
            )
        elif best_sem_cand is not None and best_sem_score >= threshold:
            hybrid_hits += 1
            best_sims.append(best_sem_score)
            matched.append(
                {
                    "jd_skill": jd_raw,
                    "resume_skill": best_sem_cand,
                    "method": "semantic",
                    "similarity": round(best_sem_score, 4),
                }
            )
        else:
            best_sims.append(max(best_sem_score, 0.0))
            missing.append(jd_raw)

    n = len(jd_skills)
    return (
        exact_hits / n,
        hybrid_hits / n,
        float(np.mean(best_sims)) if best_sims else 0.0,
        matched,
        missing,
    )


def _compute_skill_precision_focus(
    cand_skills: Sequence[str],
    all_jd_skills: Sequence[str],
    embedder: SemanticEmbedder,
    threshold: float,
) -> float:
    """Measure fraction of candidate skills aligned to JD skills (penalizes unfocused keyword stuffing)."""
    if not cand_skills or not all_jd_skills:
        return 0.0
    expanded_jd: List[str] = []
    for js in all_jd_skills:
        expanded_jd.extend(_split_jd_skill_alternatives(js))
    jd_keys = {canonical_compact_key(normalize_skill(x)) for x in expanded_jd}
    cand_norm = [normalize_skill(c) for c in cand_skills]
    jd_norm = [normalize_skill(x) for x in expanded_jd]
    sim_mat = embedder.cosine_matrix(cand_norm, jd_norm, max_length=64)

    relevant = 0
    for i, c_n in enumerate(cand_norm):
        c_key = canonical_compact_key(c_n)
        if c_key in jd_keys or float(np.max(sim_mat[i])) >= threshold:
            relevant += 1
    return relevant / len(cand_norm)


def _compute_location_compatibility(
    jd_city: str,
    work_mode: str,
    cand_locations: Sequence[str],
) -> Tuple[float, Dict[str, Any]]:
    mode_cf = work_mode.casefold().strip()
    city_cf = jd_city.casefold().strip()
    city_tokens = [t.strip(" ,") for t in city_cf.split(",") if t.strip(" ,")]
    primary_city = city_tokens[0] if city_tokens else ""

    if mode_cf == "remote":
        score = 1.0
        status = "remote_compatible"
    elif not primary_city:
        score = 1.0
        status = "jd_location_unspecified"
    else:
        cand_blob = " | ".join(cand_locations).casefold()
        if primary_city and primary_city in cand_blob:
            score = 1.0
            status = "city_match"
        elif mode_cf == "hybrid":
            score = 0.7
            status = "hybrid_relocation_or_commute"
        else:
            score = 0.4
            status = "location_mismatch_or_unknown"

    return score, {
        "jd_city": jd_city or None,
        "work_mode": work_mode or None,
        "candidate_locations": list(cand_locations),
        "status": status,
        "score": round(score, 4),
    }


def extract_pair_features(
    jd: Any,
    candidate: Any,
    embedder: Optional[SemanticEmbedder] = None,
    semantic_threshold: float = SEMANTIC_SKILL_THRESHOLD,
) -> Tuple[np.ndarray, MatchEvidence]:
    """Compute the 15-D feature vector and requirement-level reference evidence for one (JD, Candidate)."""
    emb = embedder or SemanticEmbedder()
    j = _coerce_jd(jd)
    c = _coerce_candidate(candidate)

    # 1-5: Required & Preferred Skill Matching (exact + semantic)
    req_exact, req_cov, req_mean_sim, matched_req, missing_req = _match_skill_list(
        j["required_skills"], c["skills"], emb, semantic_threshold
    )
    pref_exact, pref_cov, _, matched_pref, missing_pref = _match_skill_list(
        j["preferred_skills"], c["skills"], emb, semantic_threshold
    )

    # 6: Candidate skill focus precision (anti-stuffing)
    all_jd_skills = list(j["required_skills"]) + list(j["preferred_skills"])
    skill_prec = _compute_skill_precision_focus(c["skills"], all_jd_skills, emb, semantic_threshold)

    # 7-9: Numeric Experience features
    req_yoe = j["minimum_years"]
    cand_yoe = c["years_of_experience"]
    if req_yoe is None or float(req_yoe) <= 0:
        exp_ratio = 1.0
        meets_exp = 1.0
        exp_gap = 0.25 if (cand_yoe is not None and float(cand_yoe) > 0) else 0.0
        exp_status = "no_minimum_required"
    else:
        req_f = float(req_yoe)
        if cand_yoe is None:
            exp_ratio = 0.0
            meets_exp = 0.0
            exp_gap = -1.0
            exp_status = "not_specified_in_resume"
        else:
            cand_f = float(cand_yoe)
            exp_ratio = float(np.clip(cand_f / req_f, 0.0, 1.5))
            meets_exp = 1.0 if cand_f >= req_f else 0.0
            exp_gap = float(np.clip((cand_f - req_f) / max(req_f, 1.0), -1.0, 1.0))
            exp_status = "meets_requirement" if cand_f >= req_f else "below_requirement"

    # 10-11: Education level ratio & field similarity
    req_edu_lvl = int(j["education_level"] or 0)
    cand_edu_lvl = int(c["education_level"] or 0)
    if req_edu_lvl <= 0:
        edu_ratio = 1.0
        edu_status = "no_minimum_degree_specified"
    else:
        edu_ratio = float(np.clip(cand_edu_lvl / req_edu_lvl, 0.0, 1.25))
        if cand_edu_lvl >= req_edu_lvl:
            edu_status = "meets_or_exceeds"
        elif cand_edu_lvl > 0:
            edu_status = "below_required_level"
        else:
            edu_status = "unspecified_in_resume"

    cand_edu_items = list(c["specializations"]) + list(c["degrees"])
    jd_edu_query = " ".join([j["job_title"], *j["education"], *j["required_skills"][:3]]).strip()
    if cand_edu_items and jd_edu_query:
        edu_sims = emb.cosine_matrix([jd_edu_query], cand_edu_items, max_length=64)[0]
        edu_field_sim = float(np.clip(np.max(edu_sims), 0.0, 1.0))
    else:
        edu_field_sim = 0.0

    # 12: Role / Designation similarity (against designations + projects)
    cand_role_items = list(c["designations"]) + list(c["projects"])
    best_role_match: Optional[str] = None
    desig_sim = 0.0
    if j["job_title"] and cand_role_items:
        r_sims = emb.cosine_matrix([j["job_title"]], cand_role_items, max_length=64)[0]
        top_r = int(np.argmax(r_sims))
        desig_sim = float(np.clip(r_sims[top_r], 0.0, 1.0))
        best_role_match = cand_role_items[top_r]

    # 13: Holistic Candidate-JD profile summary cosine similarity
    cand_doc = " | ".join(
        [
            x
            for x in [
                ", ".join(c["designations"]),
                ", ".join(c["specializations"]),
                ", ".join(c["skills"]),
                ", ".join(c["projects"]),
            ]
            if x
        ]
    )
    jd_doc = " | ".join(
        [
            x
            for x in [
                j["job_title"],
                ", ".join(j["required_skills"]),
                ", ".join(j["preferred_skills"]),
                " ".join(j["responsibilities"]),
            ]
            if x
        ]
    )
    profile_jd_sim = float(np.clip(emb.cosine(cand_doc, jd_doc, max_length=128), 0.0, 1.0)) if (cand_doc and jd_doc) else 0.0

    # 14: Certifications (neutral 0.5 when JD specifies none; strip generic 'Certified' boilerplate first)
    if not j["certifications"]:
        cert_ratio = 0.5
        cert_matched: List[Dict[str, Any]] = []
        cert_missing: List[str] = []
    elif not c["certifications"]:
        cert_ratio = 0.0
        cert_matched = []
        cert_missing = list(j["certifications"])
    else:
        jd_certs_core = [_strip_cert_boilerplate(x) for x in j["certifications"]]
        cand_certs_core = [_strip_cert_boilerplate(x) for x in c["certifications"]]
        _, cert_ratio, _, raw_cm, _ = _match_skill_list(
            jd_certs_core, cand_certs_core, emb, max(semantic_threshold, 0.50)
        )
        # Map core strings back to original certification titles
        core_to_jd = dict(zip(jd_certs_core, j["certifications"]))
        core_to_cand = dict(zip(cand_certs_core, c["certifications"]))
        cert_matched = [
            {
                "jd_skill": core_to_jd.get(m["jd_skill"], m["jd_skill"]),
                "resume_skill": core_to_cand.get(m["resume_skill"], m["resume_skill"]),
                "method": m["method"],
                "similarity": m["similarity"],
            }
            for m in raw_cm
        ]
        matched_orig_jd = {m["jd_skill"] for m in cert_matched}
        cert_missing = [orig for orig in j["certifications"] if orig not in matched_orig_jd]

    # 15: Location & Work Mode Compatibility
    loc_score, loc_ref = _compute_location_compatibility(j["city"], j["work_mode"], c["locations"])

    vec = np.array(
        [
            req_exact,
            req_cov,
            req_mean_sim,
            pref_exact,
            pref_cov,
            skill_prec,
            exp_ratio,
            meets_exp,
            exp_gap,
            edu_ratio,
            edu_field_sim,
            desig_sim,
            profile_jd_sim,
            cert_ratio,
            loc_score,
        ],
        dtype=np.float32,
    )
    fdict = {name: round(float(val), 4) for name, val in zip(FEATURE_NAMES, vec)}

    evidence = MatchEvidence(
        matched_required_skills=matched_req,
        missing_required_skills=missing_req,
        matched_preferred_skills=matched_pref,
        missing_preferred_skills=missing_pref,
        experience_ref={
            "candidate_years": cand_yoe,
            "required_min_years": req_yoe,
            "required_max_years": j["maximum_years"],
            "status": exp_status,
        },
        education_ref={
            "candidate_level": cand_edu_lvl,
            "candidate_level_label": c["education_level_label"],
            "required_level": req_edu_lvl,
            "required_level_label": j["education_level_label"],
            "specializations": c["specializations"],
            "status": edu_status,
        },
        designation_ref={
            "jd_title": j["job_title"],
            "best_candidate_match": best_role_match,
            "similarity": round(desig_sim, 4),
        },
        certification_ref={
            "matched": cert_matched,
            "missing": cert_missing,
        },
        location_ref=loc_ref,
        feature_dict=fdict,
    )
    return vec, evidence
