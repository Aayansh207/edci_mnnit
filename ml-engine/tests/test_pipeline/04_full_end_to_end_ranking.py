"""Stage 4 Pipeline Test (End-to-End): JD + Resumes Folder -> Extraction -> 15-D Features -> 70/30 LambdaRank+Regressor -> Top-N Ranked Output."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from src.jd import parse_job_description_file
from src.matching import SemanticEmbedder
from src.profile.extractor import build_ner_engine, extract_profile_from_file
from src.ranking import CandidateRanker, DEFAULT_RANKER_PATH, train_and_save_ranker


def main() -> None:
    parser = argparse.ArgumentParser(description="Stage 4: Full End-to-End Resume Matching & Top-N Ranking")
    parser.add_argument("--jd", default="data/jds/sample_jd_ml.txt", help="Path to JD file (.txt/.pdf/.docx)")
    parser.add_argument("--resumes-dir", default="data/raw/resumes", help="Folder containing applicant resumes")
    parser.add_argument("--model", default=str(DEFAULT_RANKER_PATH), help="Path to candidate_ranker.pkl")
    parser.add_argument("--top-k", type=int, default=10, help="Top N candidates to return")
    parser.add_argument("--backend", choices=["hybrid", "gliner", "bert"], default="hybrid")
    args = parser.parse_args()

    jd_path = Path(args.jd) if Path(args.jd).is_absolute() else PROJECT_ROOT / args.jd
    res_dir = Path(args.resumes_dir) if Path(args.resumes_dir).is_absolute() else PROJECT_ROOT / args.resumes_dir
    model_path = Path(args.model) if Path(args.model).is_absolute() else PROJECT_ROOT / args.model

    embedder = SemanticEmbedder()
    if not model_path.exists():
        train_and_save_ranker(output_path=model_path, embedder=embedder)

    # 1. Parse & normalize JD (GLiNER 2.5)
    jd_profile = parse_job_description_file(jd_path)

    # 2. Extract & normalize all applicant resumes
    ner = build_ner_engine(args.backend)
    resume_files = sorted(
        p for p in res_dir.iterdir()
        if p.suffix.lower() in {".pdf", ".docx", ".txt", ".md", ".json"}
    )
    candidate_profiles = [
        extract_profile_from_file(p, ner_engine=ner, backend_name=args.backend)
        for p in resume_files
    ]

    # 3. Compute 15-D features + score via 70% Regression + 30% LambdaRank -> Top N
    ranker = CandidateRanker.load(model_path=model_path, embedder=embedder)
    ranked = ranker.rank_candidates(jd=jd_profile, candidates=candidate_profiles, top_k=args.top_k)

    output = {
        "stage": "4_full_end_to_end_ranking",
        "jd": {
            "job_title": jd_profile.get("job_title"),
            "company": jd_profile.get("company"),
            "experience": jd_profile.get("experience"),
            "education_level_label": jd_profile.get("education_level_label"),
            "required_skills": jd_profile.get("skills", {}).get("required", []),
            "preferred_skills": jd_profile.get("skills", {}).get("preferred", []),
        },
        "total_applicants": len(candidate_profiles),
        "top_k": args.top_k,
        "blend_weights": {"regression": ranker.reg_weight, "lambdarank": ranker.rank_weight},
        "ranked_candidates": [r.to_dict() for r in ranked],
    }
    print(json.dumps(output, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()

# ==============================================================================
# HOW TO RUN THIS FILE:
# Default (ML JD vs all resumes in data/raw/resumes, Top 10):
#   .\.venv\Scripts\python.exe tests\test_pipeline\04_full_end_to_end_ranking.py
#
# Custom JD, folder, and Top-N count:
#   .\.venv\Scripts\python.exe tests\test_pipeline\04_full_end_to_end_ranking.py --jd data/jds/sample_jd_web.txt --resumes-dir data/raw/resumes --top-k 5
# ==============================================================================
