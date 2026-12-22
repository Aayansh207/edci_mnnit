"""CLI entrypoint for Resume Extraction, JD Parsing, Ranker Training, Ranking, and PDF Reporting."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from src.jd import parse_job_description_file
from src.profile.extractor import build_ner_engine, extract_profile_from_file
from src.ranking import CandidateRanker, DEFAULT_RANKER_PATH, train_and_save_ranker
from src.reports import DEFAULT_REPORT_PDF_PATH, generate_matching_report_pdf


def main() -> None:
    parser = argparse.ArgumentParser(description="Resume Matching & Candidate Ranking CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    res_p = sub.add_parser("extract-resume", help="Extract normalized CandidateProfile from PDF/DOCX/TXT/JSON")
    res_p.add_argument("--resume", required=True, help="Path to resume file")
    res_p.add_argument("--backend", choices=["hybrid", "gliner", "bert"], default="hybrid")

    jd_p = sub.add_parser("extract-jd", help="Extract normalized JobDescriptionProfile from PDF/DOCX/TXT via GLiNER 2.5")
    jd_p.add_argument("--jd", required=True, help="Path to JD file")

    trn_p = sub.add_parser("train-ranker", help="Train LambdaRank + LGBMRegressor and save candidate_ranker.pkl")
    trn_p.add_argument("--output", default=str(DEFAULT_RANKER_PATH))
    trn_p.add_argument("--data-dir", default="data/ranking")
    trn_p.add_argument("--num-jds", type=int, default=120)
    trn_p.add_argument("--candidates-per-jd", type=int, default=20)

    rnk_p = sub.add_parser("rank-resumes", help="Rank a folder of PDF/DOCX/TXT resumes against a JD (Top N)")
    rnk_p.add_argument("--jd", required=True, help="Path to JD file")
    rnk_p.add_argument("--resumes-dir", default="data/raw/resumes", help="Folder of applicant resumes")
    rnk_p.add_argument("--model", default=str(DEFAULT_RANKER_PATH), help="Path to candidate_ranker.pkl")
    rnk_p.add_argument("--top-k", type=int, default=10, help="Number of top candidates to return")
    rnk_p.add_argument("--backend", choices=["hybrid", "gliner", "bert"], default="hybrid")

    rep_p = sub.add_parser("generate-report", help="Generate empirical matching & ranking justification PDF report")
    rep_p.add_argument("--output", default=str(DEFAULT_REPORT_PDF_PATH))
    rep_p.add_argument("--model", default=str(DEFAULT_RANKER_PATH))

    args = parser.parse_args()

    if args.command == "extract-resume":
        ner = build_ner_engine(args.backend)
        prof = extract_profile_from_file(args.resume, ner_engine=ner, backend_name=args.backend)
        print(json.dumps(prof.to_normalized_dict(), indent=2, ensure_ascii=False))
        return

    if args.command == "extract-jd":
        jd_prof = parse_job_description_file(args.jd)
        print(json.dumps(jd_prof, indent=2, ensure_ascii=False))
        return

    if args.command == "train-ranker":
        rep = train_and_save_ranker(
            output_path=args.output,
            data_dir=args.data_dir,
            num_jds=args.num_jds,
            candidates_per_jd=args.candidates_per_jd,
        )
        print(json.dumps(rep["comparison"], indent=2))
        return

    if args.command == "rank-resumes":
        jd_prof = parse_job_description_file(args.jd)
        ner = build_ner_engine(args.backend)
        files = sorted(
            p for p in Path(args.resumes_dir).iterdir()
            if p.suffix.lower() in {".pdf", ".docx", ".txt", ".md", ".json"}
        )
        profiles = [extract_profile_from_file(p, ner_engine=ner, backend_name=args.backend) for p in files]
        ranker = CandidateRanker.load(args.model)
        ranked = ranker.rank_candidates(jd_prof, profiles, top_k=args.top_k)
        print(
            json.dumps(
                {
                    "jd": {
                        "job_title": jd_prof.get("job_title"),
                        "company": jd_prof.get("company"),
                        "required_skills": jd_prof.get("skills", {}).get("required", []),
                        "preferred_skills": jd_prof.get("skills", {}).get("preferred", []),
                    },
                    "total_applicants": len(profiles),
                    "top_k": args.top_k,
                    "ranked_candidates": [r.to_dict() for r in ranked],
                },
                indent=2,
                ensure_ascii=False,
            )
        )
        return

    if args.command == "generate-report":
        res = generate_matching_report_pdf(output_pdf_path=args.output, model_path=args.model)
        print(json.dumps({"report_pdf": res["report_pdf"], "live_top_candidates": res["live_top_candidates"]}, indent=2))


if __name__ == "__main__":
    main()
