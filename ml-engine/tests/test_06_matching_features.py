"""Step 17 tests: Local all-MiniLM-L6-v2 embedder calibration and 15-D feature extraction."""

from __future__ import annotations

from src.jd import parse_job_description_file
from src.matching import (
    FEATURE_NAMES,
    SEMANTIC_SKILL_THRESHOLD,
    SemanticEmbedder,
    build_skill_threshold_benchmark,
    extract_pair_features,
)
from src.profile.extractor import build_ner_engine, extract_profile_from_file


def test_semantic_threshold_calibration_achieves_zero_hard_neg_fp():
    emb = SemanticEmbedder()
    bench = build_skill_threshold_benchmark(emb)
    assert bench["selected_threshold"] == SEMANTIC_SKILL_THRESHOLD == 0.42
    sel_row = next(r for r in bench["sweep"] if abs(r["threshold"] - SEMANTIC_SKILL_THRESHOLD) < 1e-6)
    assert sel_row["fp"] == 0
    assert sel_row["precision"] == 1.0
    assert sel_row["f1"] >= 0.85


def test_15d_feature_vector_and_evidence_on_real_resumes():
    emb = SemanticEmbedder()
    web_jd = parse_job_description_file("data/jds/sample_jd_web.txt")
    ml_jd = parse_job_description_file("data/jds/sample_jd_ml.txt")
    ner = build_ner_engine("hybrid")

    ux_prof = extract_profile_from_file("data/raw/resumes/sample_resume4.pdf", ner_engine=ner, backend_name="hybrid")
    wh_prof = extract_profile_from_file("data/raw/resumes/sample_resume3.pdf", ner_engine=ner, backend_name="hybrid")
    fashion_prof = extract_profile_from_file("data/raw/resumes/sample_resume6.pdf", ner_engine=ner, backend_name="hybrid")

    vec_web, ev_web = extract_pair_features(web_jd, ux_prof, embedder=emb)
    vec_wh, ev_wh = extract_pair_features(web_jd, wh_prof, embedder=emb)

    assert len(FEATURE_NAMES) == 15
    assert vec_web.shape == (15,)
    assert vec_wh.shape == (15,)

    # Web/UX candidate matches Frontend Web JD cleanly while Warehouse candidate has 0 required coverage
    assert ev_web.feature_dict["req_hybrid_coverage"] > ev_wh.feature_dict["req_hybrid_coverage"]
    assert ev_wh.feature_dict["req_hybrid_coverage"] == 0.0
    assert any(m["jd_skill"] == "CSS" and m["method"] == "exact" for m in ev_web.matched_required_skills)
    assert any(m["jd_skill"] == "HTML" and m["method"] == "semantic" for m in ev_web.matched_required_skills)

    # Non-ML UX candidate should have 0 false required matches on ML JD (no Sketch/Balsamiq leakage)
    _, ev_ml_ux = extract_pair_features(ml_jd, ux_prof, embedder=emb)
    assert ev_ml_ux.feature_dict["req_hybrid_coverage"] == 0.0

    # Cross-vendor certs should not falsely match on boilerplate 'Certified'
    _, ev_fashion = extract_pair_features(ml_jd, fashion_prof, embedder=emb)
    assert ev_fashion.feature_dict["certification_match_ratio"] == 0.0
