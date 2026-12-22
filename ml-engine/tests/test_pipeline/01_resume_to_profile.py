"""Stage 1 Pipeline Test: Real Resume PDF -> Text -> Hybrid NER -> Full Normalized Student Profile."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from src.profile.extractor import build_ner_engine, extract_profile_from_file
from src.profile.pdf_extractor import extract_text_from_file


def main() -> None:
    parser = argparse.ArgumentParser(description="Stage 1: Resume PDF -> Normalized Student Profile")
    parser.add_argument("--resume", default="data/raw/resumes/sample_resume4.pdf", help="Path to resume file")
    parser.add_argument("--backend", choices=["hybrid", "gliner", "bert"], default="hybrid")
    parser.add_argument("--show-raw-text", action="store_true", help="Also print extracted raw text preview")
    args = parser.parse_args()

    resume_path = Path(args.resume)
    if not resume_path.is_absolute():
        resume_path = PROJECT_ROOT / resume_path

    raw_text = extract_text_from_file(resume_path)
    ner = build_ner_engine(args.backend)
    profile = extract_profile_from_file(resume_path, ner_engine=ner, backend_name=args.backend)

    output = {
        "stage": "1_resume_to_normalized_profile",
        "resume_path": str(resume_path),
        "backend": args.backend,
        "extracted_text_chars": len(raw_text),
        **profile.to_normalized_dict(),
    }
    if args.show_raw_text:
        output["raw_text_preview"] = raw_text[:800]

    print(json.dumps(output, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()

# ==============================================================================
# HOW TO RUN THIS FILE:
# Default (sample_resume4.pdf + hybrid NER):
#   .\.venv\Scripts\python.exe tests\test_pipeline\01_resume_to_profile.py
#
# Custom resume or NER backend (hybrid / gliner / bert):
#   .\.venv\Scripts\python.exe tests\test_pipeline\01_resume_to_profile.py --resume data/raw/resumes/sample_resume3.pdf --backend hybrid --show-raw-text
# ==============================================================================
