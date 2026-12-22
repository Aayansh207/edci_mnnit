"""Step 6 verification: verify char -> word BIO -> BERT subword alignment & 80/10/10 split."""

from __future__ import annotations

from transformers import AutoTokenizer

from src.ner.bio_align import (
    align_labels_with_tokenizer,
    chunk_word_bio_examples,
    records_to_word_bio,
    spans_to_word_bio,
)
from src.ner.cleaner import clean_records, summarize_records
from src.ner.loader import load_kaggle_ner_json
from src.ner.schema import DEFAULT_SCHEMA
from src.ner.splitter import stratified_split


def test_synthetic_alignment(tokenizer) -> None:
    text = "Abhishek Jha Programming Python TensorFlow Accenture Bengaluru"
    spans = [
        (0, 12, "PERSON"),
        (13, 24, "SKILL"),
        (25, 31, "SKILL"),
        (32, 42, "SKILL"),
        (43, 52, "COMPANY"),
        (53, 62, "LOCATION"),
    ]
    words, ws, we, tags = spans_to_word_bio(text, spans, DEFAULT_SCHEMA)
    bio_strs = [DEFAULT_SCHEMA.id2label[t] for t in tags]
    print("Synthetic words :", words)
    print("Synthetic BIO   :", bio_strs)
    assert bio_strs == [
        "B-PERSON",
        "I-PERSON",
        "B-SKILL",
        "B-SKILL",   # adjacent distinct SKILL span must be B-SKILL, not I-SKILL
        "B-SKILL",
        "B-COMPANY",
        "B-LOCATION",
    ], f"Unexpected BIO tags: {bio_strs}"

    aligned = align_labels_with_tokenizer(
        {"tokens": [words], "ner_tags": [tags]},
        tokenizer=tokenizer,
        max_length=128,
        schema=DEFAULT_SCHEMA,
    )
    toks = tokenizer.convert_ids_to_tokens(aligned["input_ids"][0])
    lbls = [
        ("IGN" if x == -100 else DEFAULT_SCHEMA.id2label[x])
        for x in aligned["labels"][0]
    ]
    print("Subword alignment pairs:")
    for tok, lb in zip(toks, lbls):
        print(f"  {tok:<15} -> {lb}")
    # First and last tokens ([CLS], [SEP]) must be IGN (-100)
    assert lbls[0] == "IGN" and lbls[-1] == "IGN"
    # Multi-subword tokens (e.g. Abhishek, TensorFlow) must have IGN on continuation subwords
    assert any(t.startswith("##") and l == "IGN" for t, l in zip(toks, lbls))


def main() -> None:
    print("Loading tokenizer dslim/bert-base-NER ...")
    tokenizer = AutoTokenizer.from_pretrained("dslim/bert-base-NER")
    test_synthetic_alignment(tokenizer)

    raw = load_kaggle_ner_json("data/raw/train.json")
    cleaned, rep = clean_records(raw, include_only_skill_docs=False)
    print("\nCleaning report (multi-entity only):", rep)
    print("Label counts:", summarize_records(cleaned))

    train_r, val_r, test_r = stratified_split(cleaned, train_ratio=0.80, val_ratio=0.10, seed=42)
    print(f"\nSplit sizes: train={len(train_r)} | val={len(val_r)} | test={len(test_r)}")
    assert len({r.record_id for r in train_r} & {r.record_id for r in val_r}) == 0
    assert len({r.record_id for r in train_r} & {r.record_id for r in test_r}) == 0
    assert len({r.record_id for r in val_r} & {r.record_id for r in test_r}) == 0

    train_bio = records_to_word_bio(train_r, DEFAULT_SCHEMA)
    train_chunks = chunk_word_bio_examples(train_bio, chunk_words=200, stride_words=50)
    print(f"Train docs: {len(train_bio)} -> word chunks: {len(train_chunks)}")

    sample_batch = {
        "tokens": [c["tokens"] for c in train_chunks[:8]],
        "ner_tags": [c["ner_tags"] for c in train_chunks[:8]],
    }
    tok_out = align_labels_with_tokenizer(sample_batch, tokenizer=tokenizer, max_length=384)
    for idx in range(len(tok_out["input_ids"])):
        assert len(tok_out["input_ids"][idx]) == len(tok_out["labels"][idx])
        assert len(tok_out["input_ids"][idx]) <= 384
    print("Tokenizer alignment check passed on real train chunks!")


if __name__ == "__main__":
    main()
