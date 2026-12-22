"""Normalization & CandidateProfile Tests (pre-matching student profile verification)."""

from __future__ import annotations

from pathlib import Path

from src.profile.extractor import HybridResumeNER, build_candidate_profile, extract_profile_from_file
from src.profile.normalizer import (
    canonical_compact_key,
    deduplicate_preserving_order,
    infer_degree_level,
    is_noise_skill,
    is_non_college_platform,
    normalize_designation,
    normalize_location,
    normalize_skill,
)


def test_normalizer_aliases_and_noise_filters():
    assert canonical_compact_key("Java Script") == canonical_compact_key("JavaScript")
    assert canonical_compact_key("Node.js") == canonical_compact_key("NodeJS")
    assert normalize_skill("k8s") == "Kubernetes"
    assert normalize_skill("sklearn") == "Scikit-learn"
    assert normalize_designation("swe") == "Software Engineer"
    assert normalize_location("Bangalore") == "Bengaluru"
    assert is_noise_skill("TECHNICAL SKILLS & INTERESTS")
    assert is_noise_skill("CGPA")
    assert is_non_college_platform("LinkedIn")


def test_degree_level_and_or_minimum():
    assert infer_degree_level(["Bachelor's in Graphic Design"]) == 2
    assert infer_degree_level(["M.Tech Artificial Intelligence"]) == 3
    assert infer_degree_level(["Ph.D Computer Science"]) == 4
    assert infer_degree_level(["Bachelor's or Master's degree"], prefer_minimum_on_or=True) == 2
    assert deduplicate_preserving_order(["Python", "python", "Node.js", "NodeJS"]) == ["Python", "Node.js"]


def test_candidate_profile_filters_platforms_and_spoken_languages():
    text = (
        "Rohan Verma\n"
        "Email: rohan.verma@example.com  Phone: +91-9876543210\n"
        "GitHub: https://github.com/rohan-verma-dev\n"
        "LinkedIn: https://www.linkedin.com/in/rohan-verma-demo/\n"
        "EDUCATION\n"
        "National Institute of Technology, Allahabad\n"
        "B.Tech, Computer Science & Engineering\n"
        "TECHNICAL SKILLS & INTERESTS\n"
        "Languages: C++, Python, JavaScript, SQL\n"
        "Frameworks: FastAPI, PyTorch, Hugging Face, LightGBM\n"
    )
    ner = HybridResumeNER()
    prof = build_candidate_profile(text, ner_engine=ner, candidate_id="rohan", filename="rohan.pdf")
    assert prof.name == "Rohan Verma"
    assert "rohan.verma@example.com" in prof.emails
    assert not any("linkedin" in c.lower() for c in prof.colleges)
    assert not any("cgpa" in s.lower() or "technical skills" in s.lower() for s in prof.skills)
    assert "JavaScript" not in prof.languages and "SQL" not in prof.languages
    assert prof.education_level == 2
    norm_out = prof.to_normalized_dict()
    assert "normalized_profile" in norm_out and "normalization_stats" in norm_out
    assert norm_out["normalized_profile"]["skills"]["all_skills"] == prof.skills


def test_extract_profiles_for_sample_resumes_folder():
    ner = HybridResumeNER()
    pdfs = sorted(Path("data/raw/resumes").glob("*.pdf"))[:3]
    for pdf in pdfs:
        prof = extract_profile_from_file(pdf, ner_engine=ner)
        assert prof.filename == pdf.name
        assert len(prof.skills) >= 2
