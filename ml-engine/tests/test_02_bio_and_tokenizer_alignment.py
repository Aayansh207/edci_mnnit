"""Steps 5–7 Tests: Character spans -> BIO tags, subword alignment, chunking, and 80/10/10 split."""

from __future__ import annotations

from transformers import AutoTokenizer

from src.ner.bio_align import (
    WordBIOExample,
    align_labels_with_tokenizer,
    chunk_word_bio_examples,
    spans_to_word_bio,
)
from src.ner.cleaner import clean_records
from src.ner.loader import load_kaggle_ner_json
from src.ner.schema import DEFAULT_SCHEMA
from src.ner.splitter import stratified_split


def test_bio_adjacent_entities_preserve_b_boundaries():
    text = "Abhishek Jha Python TensorFlow Accenture Bengaluru"
    spans = [
        (0, 12, "PERSON"),
        (13, 19, "SKILL"),
        (20, 30, "SKILL"),
        (31, 40, "COMPANY"),
        (41, 50, "LOCATION"),
    ]
    words, _, _, tags = spans_to_word_bio(text, spans, DEFAULT_SCHEMA)
    bio = [DEFAULT_SCHEMA.id2label[t] for t in tags]
    assert words == ["Abhishek", "Jha", "Python", "TensorFlow", "Accenture", "Bengaluru"]
    assert bio == ["B-PERSON", "I-PERSON", "B-SKILL", "B-SKILL", "B-COMPANY", "B-LOCATION"]


def test_bert_subword_alignment_masks_continuations_and_special_tokens():
    tokenizer = AutoTokenizer.from_pretrained("dslim/bert-base-NER", local_files_only=True)
    words = ["Abhishek", "TensorFlow", "Bengaluru"]
    tags = [
        DEFAULT_SCHEMA.label2id["B-PERSON"],
        DEFAULT_SCHEMA.label2id["B-SKILL"],
        DEFAULT_SCHEMA.label2id["B-LOCATION"],
    ]
    aligned = align_labels_with_tokenizer(
        {"tokens": [words], "ner_tags": [tags]},
        tokenizer=tokenizer,
        max_length=64,
        schema=DEFAULT_SCHEMA,
    )
    toks = tokenizer.convert_ids_to_tokens(aligned["input_ids"][0])
    lbls = aligned["labels"][0]
    assert lbls[0] == -100 and lbls[-1] == -100
    assert any(t.startswith("##") and l == -100 for t, l in zip(toks, lbls))


def test_chunk_boundary_repairs_dangling_i_tag():
    words = [f"w{i}" for i in range(15)]
    tags = [DEFAULT_SCHEMA.label2id["O"]] * 15
    tags[9] = DEFAULT_SCHEMA.label2id["B-DESIGNATION"]
    tags[10] = DEFAULT_SCHEMA.label2id["I-DESIGNATION"]
    ex = WordBIOExample(1, "multi_other", words, list(range(15)), list(range(1, 16)), tags)
    chunks = chunk_word_bio_examples([ex], chunk_words=10, stride_words=0, schema=DEFAULT_SCHEMA)
    assert len(chunks) == 2
    assert DEFAULT_SCHEMA.id2label[chunks[1]["ner_tags"][0]] == "B-DESIGNATION"


def test_stratified_split_has_zero_document_leakage():
    raw = load_kaggle_ner_json("data/raw/train.json")
    cleaned, _ = clean_records(raw, include_only_skill_docs=False)
    tr, va, te = stratified_split(cleaned, 0.80, 0.10, seed=42)
    assert len(tr) + len(va) + len(te) == len(cleaned)
    tr_ids = {r.record_id for r in tr}
    va_ids = {r.record_id for r in va}
    te_ids = {r.record_id for r in te}
    assert not (tr_ids & va_ids)
    assert not (tr_ids & te_ids)
    assert not (va_ids & te_ids)
