"""Steps 8–14 Tests: Seqeval metrics, Regex, BERT v2 NER, GLiNER, and Hybrid NER."""

from __future__ import annotations

from pathlib import Path

from src.ner.bert_ner import BertResumeNER
from src.ner.evaluate_ner import evaluate_bio_sequences
from src.ner.gliner_ner import GlinerResumeNER
from src.ner.regex_extractors import extract_contact_and_meta
from src.profile.extractor import HybridResumeNER
from src.profile.pdf_extractor import extract_text_from_pdf


def test_seqeval_exact_span_metrics():
    golds = [["B-PERSON", "I-PERSON", "O", "B-SKILL", "O"]]
    preds = [["B-PERSON", "I-PERSON", "O", "B-COMPANY", "O"]]
    res = evaluate_bio_sequences(preds, golds)
    assert res["precision"] == 0.5
    assert res["recall"] == 0.5
    assert res["f1"] == 0.5
    assert res["per_entity"]["PERSON"]["f1"] == 1.0
    assert res["per_entity"]["SKILL"]["recall"] == 0.0


def test_regex_extracts_contacts_links_and_yoe():
    text = (
        "Rohan Verma\n+91-9876543210\nrohan.verma@example.com\n"
        "linkedin.com/in/rohan-verma\ngithub.com/rohan-verma-dev\n"
        "09/2018 - 05/2022\n06/2022 - Present"
    )
    meta = extract_contact_and_meta(text)
    assert meta["emails"] == ["rohan.verma@example.com"]
    assert "+91-9876543210" in meta["phones"]
    assert "github.com/rohan-verma-dev" in meta["links"]
    assert meta["experience_estimate"]["years"] >= 7.0


def test_bert_v2_and_gliner_on_sample_resume():
    model_dir = Path("models/bert_resume_ner_v2")
    assert model_dir.exists()
    text = extract_text_from_pdf("data/raw/resumes/sample_resume4.pdf")

    bert = BertResumeNER(model_dir)
    b_ents = bert.predict_entities(text)
    b_labels = {e["label"] for e in b_ents}
    assert len(b_ents) >= 3
    assert "PERSON" in b_labels or "DESIGNATION" in b_labels

    gliner = GlinerResumeNER("urchade/gliner_small-v2.1", threshold=0.28)
    g_ents = gliner.predict_entities(text)
    assert any(e["label"] == "PERSON" for e in g_ents)

    hybrid = HybridResumeNER()
    h_ents = hybrid.predict_entities(text)
    assert any(e["label"].startswith("SKILL") for e in h_ents)
    assert len(h_ents) >= len(g_ents)
