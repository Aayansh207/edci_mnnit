"""Steps 18 & 19 tests: LambdaRank + Regressor model, 70/30 ranking on real resumes, and PDF report."""

from __future__ import annotations

from pathlib import Path

from src.jd import parse_job_description_file
from src.matching import SemanticEmbedder
from src.profile.extractor import build_ner_engine, extract_profile_from_file
from src.ranking import CandidateRanker, DEFAULT_RANKER_PATH
from src.reports import DEFAULT_REPORT_PDF_PATH


def test_saved_ranker_artifact_metrics_and_blend():
    assert Path(DEFAULT_RANKER_PATH).exists(), "Run train-ranker first to create candidate_ranker.pkl"
    data_dir = Path("data/ranking")
    for fname in ("jds.json", "train_pairs.jsonl", "test_pairs.jsonl", "dataset_summary.json"):
        assert (data_dir / fname).exists(), f"Missing persisted ranking dataset file: {data_dir / fname}"
    assert len((data_dir / "train_pairs.jsonl").read_text(encoding="utf-8").splitlines()) == 1920
    assert len((data_dir / "test_pairs.jsonl").read_text(encoding="utf-8").splitlines()) == 480

    ranker = CandidateRanker.load(DEFAULT_RANKER_PATH, embedder=SemanticEmbedder())
    assert ranker.reg_weight == 0.70
    assert ranker.rank_weight == 0.30
    assert len(ranker.feature_names) == 15

    comp = ranker.eval_report["comparison"]
    hyb = comp["hybrid_70_30"]
    base = comp["exact_skill_baseline"]
    assert hyb["ndcg_at_10"] > base["ndcg_at_10"]
    assert hyb["ndcg_at_5"] >= 0.95
    assert hyb["spearman_rho"] >= 0.95


def test_real_resume_ranking_ml_and_web_jds():
    emb = SemanticEmbedder()
    ranker = CandidateRanker.load(DEFAULT_RANKER_PATH, embedder=emb)
    ner = build_ner_engine("hybrid")
    profiles = [
        extract_profile_from_file(p, ner_engine=ner, backend_name="hybrid")
        for p in sorted(Path("data/raw/resumes").glob("*.pdf"))
    ]
    assert len(profiles) == 5

    # 1. Frontend Web JD -> John Huber (#1 with clear margin)
    web_jd = parse_job_description_file("data/jds/sample_jd_web.txt")
    web_ranked = ranker.rank_candidates(web_jd, profiles, top_k=5)
    assert [r.rank for r in web_ranked] == [1, 2, 3, 4, 5]
    assert web_ranked[0].source_file == "sample_resume4.pdf"
    assert web_ranked[0].final_score - web_ranked[1].final_score >= 25.0
    assert "70% Reg=" in web_ranked[0].explanation
    assert "Missing required:" in web_ranked[0].explanation

    # 2. ML & GenAI JD -> monotonic ordering with low unrelated scores
    ml_jd = parse_job_description_file("data/jds/sample_jd_ml.txt")
    ml_ranked = ranker.rank_candidates(ml_jd, profiles, top_k=5)
    assert [r.rank for r in ml_ranked] == [1, 2, 3, 4, 5]
    assert ml_ranked[0].final_score >= ml_ranked[1].final_score >= ml_ranked[-1].final_score


def test_matching_justification_pdf_report_exists_and_readable():
    import pymupdf

    pdf_path = Path(DEFAULT_REPORT_PDF_PATH)
    assert pdf_path.exists()
    assert pdf_path.stat().st_size > 10_000
    doc = pymupdf.open(str(pdf_path))
    assert len(doc) >= 4
    full_text = "\n".join(page.get_text("text") for page in doc)
    assert "0.42" in full_text
    assert "70% Reg" in full_text or "70%" in full_text
    assert "John Huber" in full_text
