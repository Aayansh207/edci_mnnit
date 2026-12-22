"""Step 20: Local FastAPI Server & Interactive Test UI Integration Tests."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from src.api import app

client = TestClient(app)


def test_home_ui_health_and_samples():
    home_resp = client.get("/")
    assert home_resp.status_code == 200
    assert "color-scheme" in home_resp.text
    assert "Resume Matching" in home_resp.text
    assert 'id="backend"' not in home_resp.text

    health_resp = client.get("/health")
    assert health_resp.status_code == 200
    h = health_resp.json()
    assert h["status"] == "ok"
    assert h["sample_resumes_count"] >= 5
    assert h["sample_jds_count"] >= 2

    samples_resp = client.get("/samples")
    assert samples_resp.status_code == 200
    s = samples_resp.json()
    assert any("sample_jd_ml.txt" == j["filename"] for j in s["sample_jds"])
    assert "sample_resume4.pdf" in s["sample_resumes"]


def test_api_parse_jd_and_extract_resume():
    jd_text = Path("data/jds/sample_jd_web.txt").read_text(encoding="utf-8")
    jd_resp = client.post("/parse-jd", data={"jd_text": jd_text})
    assert jd_resp.status_code == 200
    jd_json = jd_resp.json()
    assert "Web" in (jd_json["job_title"] or "")
    assert any(s.lower() == "css" for s in jd_json["skills"]["required"])

    with Path("data/raw/resumes/sample_resume4.pdf").open("rb") as f:
        res_resp = client.post(
            "/extract-resume",
            data={"backend": "hybrid"},
            files={"file": ("sample_resume4.pdf", f, "application/pdf")},
        )
    assert res_resp.status_code == 200
    prof = res_resp.json()["normalized_profile"]
    assert prof["personal_info"]["name"] == "John Huber"
    assert prof["source_file"] == "sample_resume4.pdf"


def test_api_rank_with_samples_and_uploaded_file():
    jd_text = Path("data/jds/sample_jd_web.txt").read_text(encoding="utf-8")
    with Path("data/raw/resumes/sample_resume4.pdf").open("rb") as f:
        rank_resp = client.post(
            "/rank",
            data={"jd_text": jd_text, "use_sample_resumes": "true", "top_k": "5", "backend": "hybrid"},
            files={"resumes": ("uploaded_web.pdf", f, "application/pdf")},
        )
    assert rank_resp.status_code == 200
    payload = rank_resp.json()
    assert payload["total_applicants"] == 6  # 1 uploaded + 5 built-in samples
    assert len(payload["ranked_candidates"]) == 5
    top1 = payload["ranked_candidates"][0]
    assert top1["rank"] == 1
    assert top1["name"] == "John Huber"
    assert "70% Reg=" in top1["explanation"]
