"""Stage 3 Pipeline Test (Pre-Ranking): Resume + JD -> 15-Dimensional Feature Vector & MatchEvidence."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from src.jd import parse_job_description_file
from src.matching import FEATURE_NAMES, SEMANTIC_SKILL_THRESHOLD, SemanticEmbedder, extract_pair_features
from src.profile.extractor import build_ner_engine, extract_profile_from_file


def main() -> None:
    parser = argparse.ArgumentParser(description="Stage 3: 15-D Feature Vector & Evidence (Pre-Ranking)")
    parser.add_argument("--jd", default="data/jds/sample_jd_web.txt", help="Path to JD file")
    parser.add_argument("--resume", default="data/raw/resumes/sample_resume4.pdf", help="Path to candidate resume")
    parser.add_argument("--backend", choices=["hybrid", "gliner", "bert"], default="hybrid")
    args = parser.parse_args()

    jd_path = Path(args.jd) if Path(args.jd).is_absolute() else PROJECT_ROOT / args.jd
    res_path = Path(args.resume) if Path(args.resume).is_absolute() else PROJECT_ROOT / args.resume

    jd_profile = parse_job_description_file(jd_path)
    ner = build_ner_engine(args.backend)
    cand_profile = extract_profile_from_file(res_path, ner_engine=ner, backend_name=args.backend)

    embedder = SemanticEmbedder()
    vec, evidence = extract_pair_features(
        jd=jd_profile,
        candidate=cand_profile,
        embedder=embedder,
        semantic_threshold=SEMANTIC_SKILL_THRESHOLD,
    )

    output = {
        "stage": "3_pre_ranking_15d_features",
        "jd_file": str(jd_path),
        "jd_title": jd_profile.get("job_title"),
        "candidate_name": cand_profile.name,
        "resume_file": str(res_path),
        "semantic_threshold": SEMANTIC_SKILL_THRESHOLD,
        "feature_count": len(FEATURE_NAMES),
        "feature_vector_list": [round(float(x), 4) for x in vec.tolist()],
        "feature_vector_named": evidence.feature_dict,
        "evidence": {
            "matched_required_skills": evidence.matched_required_skills,
            "missing_required_skills": evidence.missing_required_skills,
            "matched_preferred_skills": evidence.matched_preferred_skills,
            "missing_preferred_skills": evidence.missing_preferred_skills,
            "experience_ref": evidence.experience_ref,
            "education_ref": evidence.education_ref,
            "designation_ref": evidence.designation_ref,
            "certification_ref": evidence.certification_ref,
            "location_ref": evidence.location_ref,
        },
    }
    print(json.dumps(output, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()

# ==============================================================================
# HOW TO RUN THIS FILE:
# Default (sample_jd_web.txt vs sample_resume4.pdf):
#   .\.venv\Scripts\python.exe tests\test_pipeline\03_feature_extraction_15d.py
#
# Custom JD and Resume:
#   .\.venv\Scripts\python.exe tests\test_pipeline\03_feature_extraction_15d.py --jd data/jds/sample_jd_ml.txt --resume data/raw/resumes/sample_resume3.pdf
# ==============================================================================
