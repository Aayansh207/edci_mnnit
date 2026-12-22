"""Basic Foundational Tests: PDF text extraction and real-resume entity checks."""

from __future__ import annotations

from pathlib import Path
import pymupdf

from src.ner.bert_ner import BertResumeNER
from src.ner.gliner_ner import GlinerResumeNER
from src.ner.regex_extractors import extract_contact_and_meta
from src.profile.extractor import HybridResumeNER, extract_profile_from_file
from src.profile.pdf_extractor import extract_text_from_file, extract_text_from_pdf


def test_basic_create_and_extract_text_from_pdf(tmp_path: Path):
    """Create a fresh PDF and verify PyMuPDF text extraction recovers all sections."""
    pdf_path = tmp_path / "student_sample.pdf"
    doc = pymupdf.open()
    page = doc.new_page()
    lines = [
        "Ananya Sharma",
        "ananya.sharma@gmail.com | +91 9876543210 | Bengaluru",
        "EXPERIENCE",
        "Data Scientist - Flipkart (06/2021 - Present)",
        "EDUCATION",
        "IIT Delhi - B.Tech Computer Science",
        "SKILLS",
        "Python, PyTorch, SQL, Docker",
    ]
    y = 50
    for ln in lines:
        page.insert_text((50, y), ln, fontsize=11)
        y += 18
    doc.save(str(pdf_path))
    doc.close()

    text = extract_text_from_pdf(pdf_path)
    assert "Ananya Sharma" in text
    assert "ananya.sharma@gmail.com" in text
    assert "Python, PyTorch, SQL, Docker" in text

    info = extract_text_from_file(pdf_path)
    assert info["source_type"] == "pdf"
    assert "IIT Delhi" in info["text"]


def test_basic_extract_text_from_real_resume_pdfs():
    """Verify text extraction across real PDFs in data/raw/resumes/."""
    resumes_dir = Path("data/raw/resumes")
    pdfs = sorted(resumes_dir.glob("*.pdf"))
    assert len(pdfs) >= 1
    for pdf in pdfs[:3]:
        txt = extract_text_from_pdf(pdf)
        assert len(txt) > 100


def test_basic_check_entities_on_real_resume_pdf():
    """Verify Regex, BERT v2, GLiNER, and Hybrid entity extraction on a real sample PDF."""
    sample_pdf = Path("data/raw/resumes/sample_resume4.pdf")
    assert sample_pdf.exists()
    text = extract_text_from_pdf(sample_pdf)

    meta = extract_contact_and_meta(text)
    assert len(meta["emails"]) >= 1 or len(meta["phones"]) >= 1 or len(meta["links"]) >= 1

    bert = BertResumeNER("models/bert_resume_ner_v2")
    b_ents = bert.predict_entities(text)
    assert len(b_ents) >= 3

    gliner = GlinerResumeNER("urchade/gliner_small-v2.1", threshold=0.28)
    g_ents = gliner.predict_entities(text)
    assert len(g_ents) >= 3

    hybrid = HybridResumeNER()
    h_ents = hybrid.predict_entities(text)
    assert len(h_ents) >= len(g_ents)
    for ent in h_ents:
        assert 0 <= ent["start"] < ent["end"] <= len(text)
        assert ent["text"]


def test_basic_build_structured_profile_from_real_pdf():
    """Verify full CandidateProfile creation from a real student PDF."""
    ner = HybridResumeNER()
    profile = extract_profile_from_file("data/raw/resumes/sample_resume4.pdf", ner_engine=ner)
    assert profile.name and profile.name != "Unknown Candidate"
    assert len(profile.skills) >= 3
    assert profile.raw_text
