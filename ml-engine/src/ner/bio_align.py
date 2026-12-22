"""Steps 5 & 6: Character-span -> word BIO conversion and BERT subword alignment."""

from __future__ import annotations

import re
from collections import Counter
from dataclasses import dataclass
from typing import Dict, List, Sequence, Tuple

from src.ner.loader import RawResumeRecord, Span
from src.ner.schema import DEFAULT_SCHEMA, LabelSchema


_WORD_RE = re.compile(r"\S+")


@dataclass
class WordBIOExample:
    record_id: int
    source_tag: str
    words: List[str]
    word_starts: List[int]
    word_ends: List[int]
    bio_tags: List[int]


def spans_to_word_bio(
    text: str,
    spans: Sequence[Span],
    schema: LabelSchema = DEFAULT_SCHEMA,
) -> Tuple[List[str], List[int], List[int], List[int]]:
    """Convert non-overlapping character spans into word tokens and BIO tag IDs.

    Uses character-overlap majority vote per whitespace-delimited word token so
    annotations starting/ending mid-punctuation align deterministically.
    """
    words: List[str] = []
    word_starts: List[int] = []
    word_ends: List[int] = []

    for m in _WORD_RE.finditer(text):
        words.append(m.group())
        word_starts.append(m.start())
        word_ends.append(m.end())

    if not words:
        return [], [], [], []

    # Map each character index inside a span to (span_index, label) so adjacent
    # entities of the same type still receive distinct B- tags!
    char_map: Dict[int, Tuple[int, str]] = {}
    for span_idx, (s, e, lbl) in enumerate(spans):
        if f"B-{lbl}" not in schema.label2id:
            continue
        for c in range(max(0, s), min(len(text), e)):
            char_map[c] = (span_idx, lbl)

    o_id = schema.label2id["O"]
    bio_tags: List[int] = []
    prev_span_idx: int | None = None
    prev_label: str | None = None

    for ws, we in zip(word_starts, word_ends):
        hits = [char_map[c] for c in range(ws, we) if c in char_map]
        if not hits:
            bio_tags.append(o_id)
            prev_span_idx = None
            prev_label = None
            continue

        (span_idx, lbl), _ = Counter(hits).most_common(1)[0]
        if span_idx == prev_span_idx and lbl == prev_label:
            prefix = "I"
        else:
            prefix = "B"
        bio_tags.append(schema.label2id[f"{prefix}-{lbl}"])
        prev_span_idx = span_idx
        prev_label = lbl

    return words, word_starts, word_ends, bio_tags


def records_to_word_bio(
    records: Sequence[RawResumeRecord],
    schema: LabelSchema = DEFAULT_SCHEMA,
) -> List[WordBIOExample]:
    examples: List[WordBIOExample] = []
    for rec in records:
        words, ws, we, tags = spans_to_word_bio(rec.text, rec.annotations, schema=schema)
        if not words:
            continue
        examples.append(
            WordBIOExample(
                record_id=rec.record_id,
                source_tag=rec.source_tag,
                words=words,
                word_starts=ws,
                word_ends=we,
                bio_tags=tags,
            )
        )
    return examples


def chunk_word_bio_examples(
    examples: Sequence[WordBIOExample],
    chunk_words: int = 200,
    stride_words: int = 50,
    schema: LabelSchema = DEFAULT_SCHEMA,
) -> List[Dict]:
    """Split long resumes into word chunks so BERT never truncates the bottom of a CV."""
    chunks: List[Dict] = []
    step = max(1, chunk_words - stride_words)
    for ex in examples:
        n = len(ex.words)
        if n <= chunk_words:
            chunks.append(
                {
                    "record_id": ex.record_id,
                    "chunk_idx": 0,
                    "word_offset": 0,
                    "source_tag": ex.source_tag,
                    "tokens": ex.words,
                    "ner_tags": ex.bio_tags,
                }
            )
            continue

        c_idx = 0
        for start in range(0, n, step):
            end = min(n, start + chunk_words)
            sub_tags = list(ex.bio_tags[start:end])
            # Fix dangling I- tag at the boundary of a chunk -> B-
            if sub_tags:
                first_lbl = schema.id2label[sub_tags[0]]
                if first_lbl.startswith("I-"):
                    sub_tags[0] = schema.label2id["B-" + first_lbl[2:]]

            chunks.append(
                {
                    "record_id": ex.record_id,
                    "chunk_idx": c_idx,
                    "word_offset": start,
                    "source_tag": ex.source_tag,
                    "tokens": ex.words[start:end],
                    "ner_tags": sub_tags,
                }
            )
            c_idx += 1
            if end == n:
                break
    return chunks


def align_labels_with_tokenizer(
    examples: Dict[str, List],
    tokenizer,
    max_length: int = 384,
    label_all_subwords: bool = False,
    schema: LabelSchema = DEFAULT_SCHEMA,
) -> Dict[str, List]:
    """Tokenize word lists and align BIO tags to BERT subwords via word_ids()."""
    tokenized = tokenizer(
        examples["tokens"],
        truncation=True,
        max_length=max_length,
        is_split_into_words=True,
    )
    aligned_labels: List[List[int]] = []

    for i, word_tags in enumerate(examples["ner_tags"]):
        word_ids = tokenized.word_ids(batch_index=i)
        prev_word_id = None
        label_ids: List[int] = []
        for wid in word_ids:
            if wid is None:
                label_ids.append(-100)
            elif wid != prev_word_id:
                label_ids.append(int(word_tags[wid]))
            else:
                if label_all_subwords:
                    lbl_str = schema.id2label[int(word_tags[wid])]
                    if lbl_str.startswith("B-"):
                        label_ids.append(schema.label2id["I-" + lbl_str[2:]])
                    else:
                        label_ids.append(int(word_tags[wid]))
                else:
                    label_ids.append(-100)
            prev_word_id = wid
        aligned_labels.append(label_ids)

    tokenized["labels"] = aligned_labels
    return tokenized
