"""Steps 1–4 Tests: Dataset loading, subset separation, span cleaning, and BIO schema."""

from __future__ import annotations

from pathlib import Path

from src.ner.cleaner import clean_records, summarize_records
from src.ner.loader import RawResumeRecord, load_kaggle_ner_json
from src.ner.schema import DEFAULT_SCHEMA, KAGGLE_ENTITY_LABELS


def test_schema_preserves_14_labels_and_29_bio_tags():
    assert len(KAGGLE_ENTITY_LABELS) == 14
    assert DEFAULT_SCHEMA.num_labels == 29
    assert DEFAULT_SCHEMA.bio_labels[0] == "O"
    assert DEFAULT_SCHEMA.label2id["B-SKILL"] != DEFAULT_SCHEMA.label2id["I-SKILL"]


def test_cleaner_removes_skill_noise_and_resolves_overlaps():
    rec = RawResumeRecord(
        record_id=1,
        text="CURRICULUM VITAE Python and Machine Learning at Google",
        annotations=[
            (0, 16, "SKILL"),
            (17, 23, "SKILL"),
            (24, 27, "SKILL"),
            (28, 44, "SKILL"),
            (48, 54, "COMPANY"),
            (48, 54, "SKILL"),
        ],
        is_only_skill=False,
    )
    cleaned, rep = clean_records([rec], include_only_skill_docs=False)
    assert len(cleaned) == 1
    labels = [(cleaned[0].text[s:e], l) for s, e, l in cleaned[0].annotations]
    assert labels == [("Python", "SKILL"), ("Machine Learning", "SKILL"), ("Google", "COMPANY")]
    assert rep.dropped_overlap == 1
    assert rep.dropped_skill_noise == 2


def test_kaggle_dataset_separates_only_skill_and_multi_entity():
    train_path = Path("data/raw/train.json")
    assert train_path.exists(), "data/raw/train.json missing"
    raw = load_kaggle_ner_json(train_path)
    assert len(raw) == 5960
    assert sum(1 for r in raw if r.is_only_skill) == 4972
    assert sum(1 for r in raw if not r.is_only_skill) == 988

    cleaned_multi, rep = clean_records(raw, include_only_skill_docs=False)
    assert len(cleaned_multi) == 988
    assert rep.spans_out > 40000
    counts = summarize_records(cleaned_multi)
    assert {"SKILL", "PERSON", "DESIGNATION"}.issubset(counts.keys())
