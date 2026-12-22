"""GLiNER 2.5 (fastino/gliner2.5-base-v1) Job Description Parser Tests."""

from __future__ import annotations

from pathlib import Path
import pymupdf
import pytest

from src.jd import parse_job_description, parse_job_description_file


SOFTWARE_ENGINEER_JD = """
Senior Software Engineer — Backend
Company: CloudScale Systems
Location: Hyderabad, India (Hybrid)
Employment Type: Full-time
Compensation: ₹22-30 LPA

About the Role:
We are looking for a Senior Software Engineer with 4-7 years of experience in building scalable distributed backend services.

Responsibilities:
- Design and maintain high-throughput REST and gRPC microservices.
- Optimize PostgreSQL queries and Redis caching layers for low latency.
- Collaborate with product and DevOps teams on CI/CD pipelines and observability.

Required Qualifications:
- Bachelor's degree in Computer Science or Software Engineering.
- Must have strong proficiency in Python, Go, and PostgreSQL.
- Hands-on experience with Docker, Kubernetes, and microservices architecture.

Preferred Qualifications:
- Knowledge of Apache Kafka and Terraform is an added advantage.
- AWS Certified Solutions Architect certification is a plus.
"""


def _assert_schema_shape(parsed: dict) -> None:
    expected_keys = {
        "job_title", "company", "location", "employment_type",
        "experience", "education", "education_level", "education_level_label",
        "skills", "certifications", "responsibilities", "salary",
    }
    assert set(parsed.keys()) == expected_keys
    assert set(parsed["location"].keys()) == {"city", "work_mode"}
    assert set(parsed["experience"].keys()) == {"minimum_years", "maximum_years", "experience_level"}
    assert set(parsed["skills"].keys()) == {"required", "preferred"}


def test_parse_software_engineer_jd_gliner25():
    result = parse_job_description(SOFTWARE_ENGINEER_JD)
    _assert_schema_shape(result)
    assert result["job_title"] is not None
    assert result["location"]["work_mode"] == "Hybrid"
    assert result["experience"]["minimum_years"] == 4
    assert result["experience"]["maximum_years"] == 7
    assert result["education_level"] == 2
    assert len(result["skills"]["required"]) >= 3
    assert len(result["skills"]["preferred"]) >= 1
    assert len(result["responsibilities"]) >= 2
    assert result["salary"] is not None


def test_parse_unstructured_prose_finance_jd():
    prose_jd = (
        "We are hiring a Senior Financial Analyst at Meridian Capital Partners in Chicago (Hybrid, Full-time). "
        "The ideal candidate brings 5 to 8 years of experience in corporate finance or investment banking and holds "
        "a Master's degree in Finance or Accounting. You will build three-statement financial models, lead quarterly "
        "variance analysis, and prepare board-ready investor decks. Proficiency in Excel, financial modeling, and SQL "
        "is mandatory. Knowledge of Tableau or Python would be an added advantage, and CFA charterholder status is preferred."
    )
    result = parse_job_description(prose_jd)
    _assert_schema_shape(result)
    assert result["job_title"] == "Senior Financial Analyst"
    assert result["company"] == "Meridian Capital Partners"
    assert result["location"]["work_mode"] == "Hybrid"
    assert result["experience"]["minimum_years"] == 5
    assert result["experience"]["maximum_years"] == 8
    assert result["education_level"] == 3
    assert any(s.lower() == "sql" for s in result["skills"]["required"])
    assert any(s.lower() == "python" for s in result["skills"]["preferred"])


def test_parse_required_vs_preferred_section_heading():
    devops_jd = """
    Role: Cloud & DevOps Engineer
    Org: OrbitStack Inc.
    Work Mode: Remote | Contract
    Experience Required: 3-6 years in cloud infrastructure automation.

    Essential Qualifications:
    * Mandatory hands-on experience with AWS, Terraform, Kubernetes, and Linux.
    * Familiarity with CI/CD pipelines and Prometheus monitoring.

    Bonus Qualifications:
    * Experience with Helm or ArgoCD is desirable.
    """
    result = parse_job_description(devops_jd)
    _assert_schema_shape(result)
    req_lower = [s.lower() for s in result["skills"]["required"]]
    pref_lower = [s.lower() for s in result["skills"]["preferred"]]
    assert any("prometheus" in s for s in req_lower)
    assert any("ci/cd" in s for s in req_lower)
    assert any("helm" in s for s in pref_lower)
    assert any("argocd" in s for s in pref_lower)


def test_parse_jd_from_pdf_file_and_sample_files(tmp_path: Path):
    txt_jd = Path("data/jds/sample_jd_ml.txt")
    assert txt_jd.exists()
    res_txt = parse_job_description_file(txt_jd)
    _assert_schema_shape(res_txt)
    assert res_txt["experience"]["minimum_years"] == 2
    assert res_txt["education_level"] == 2  # "Bachelor's or Master's" -> min Bachelor's (2)
    assert any(s.lower() == "python" for s in res_txt["skills"]["required"])

    # Also test a PDF JD directly
    pdf_jd = tmp_path / "jd.pdf"
    doc = pymupdf.open()
    page = doc.new_page()
    y = 50
    for ln in txt_jd.read_text(encoding="utf-8").splitlines():
        page.insert_text((45, y), ln, fontsize=10)
        y += 15
    doc.save(str(pdf_jd))
    doc.close()

    res_pdf = parse_job_description_file(pdf_jd)
    _assert_schema_shape(res_pdf)
    assert res_pdf["location"]["work_mode"] == "Hybrid"
    assert res_pdf["experience"]["minimum_years"] == 2


def test_empty_jd_raises_value_error():
    with pytest.raises(ValueError):
        parse_job_description("   ")
