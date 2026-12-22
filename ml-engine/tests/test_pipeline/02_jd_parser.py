"""Stage 2 Pipeline Test: Job Description (.txt / .pdf / .docx) -> GLiNER 2.5 -> Normalized JD Profile."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from src.jd import parse_job_description_file


def main() -> None:
    parser = argparse.ArgumentParser(description="Stage 2: JD Parser (GLiNER 2.5) -> Normalized JD Profile")
    parser.add_argument("--jd", default="data/jds/sample_jd_ml.txt", help="Path to JD (.txt, .pdf, .docx)")
    args = parser.parse_args()

    jd_path = Path(args.jd)
    if not jd_path.is_absolute():
        jd_path = PROJECT_ROOT / jd_path

    jd_profile = parse_job_description_file(jd_path)
    output = {
        "stage": "2_jd_parser_gliner25",
        "jd_path": str(jd_path),
        "parsed_jd": jd_profile,
    }
    print(json.dumps(output, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()

# ==============================================================================
# HOW TO RUN THIS FILE:
# Default (data/jds/sample_jd_ml.txt):
#   .\.venv\Scripts\python.exe tests\test_pipeline\02_jd_parser.py
#
# Custom JD (.txt / .pdf / .docx):
#   .\.venv\Scripts\python.exe tests\test_pipeline\02_jd_parser.py --jd data/jds/sample_jd_web.txt
# ==============================================================================
