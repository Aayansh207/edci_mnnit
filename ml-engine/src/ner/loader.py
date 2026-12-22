"""Step 3: Dataset loader for character-offset resume NER records."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Tuple


Span = Tuple[int, int, str]


@dataclass
class RawResumeRecord:
    record_id: int
    text: str
    annotations: List[Span]
    source_tag: str = "unknown"
    is_only_skill: bool = False
    metadata: Dict[str, Any] = field(default_factory=dict)


def _normalize_text_preserve_len(text: str) -> str:
    """Replace problematic control chars with spaces so character offsets stay aligned."""
    if not isinstance(text, str):
        return ""
    chars = []
    for ch in text:
        if ch in ("\r", "\x00"):
            chars.append(" ")
        else:
            chars.append(ch)
    return "".join(chars)


def _infer_source_tag(text: str, labels: set[str]) -> str:
    if labels == {"SKILL"}:
        return "only_skill_hf"
    if "indeed.com/r/" in text:
        return "multi_indeed_dot"
    if "httpwwwindeedcomr" in text:
        return "multi_indeed_compact"
    return "multi_other"


def load_kaggle_ner_json(path: str | Path) -> List[RawResumeRecord]:
    """Load JSON or JSONL dataset and validate basic character bounds."""
    path = Path(path)
    raw_str = path.read_text(encoding="utf-8", errors="replace").strip()
    if raw_str.startswith("["):
        raw_items = json.loads(raw_str)
    else:
        raw_items = [json.loads(line) for line in raw_str.splitlines() if line.strip()]

    records: List[RawResumeRecord] = []
    for idx, item in enumerate(raw_items):
        text = _normalize_text_preserve_len(item.get("text", ""))
        if not text.strip():
            continue

        spans: List[Span] = []
        label_set: set[str] = set()
        for ann in item.get("annotations", []):
            if not isinstance(ann, (list, tuple)) or len(ann) < 3:
                continue
            try:
                start = int(ann[0])
                end = int(ann[1])
                label = str(ann[2]).strip().upper()
            except (TypeError, ValueError):
                continue

            start = max(0, start)
            end = min(len(text), end)
            if start >= end or not label:
                continue
            spans.append((start, end, label))
            label_set.add(label)

        if not spans:
            continue

        records.append(
            RawResumeRecord(
                record_id=idx,
                text=text,
                annotations=spans,
                source_tag=_infer_source_tag(text, label_set),
                is_only_skill=(label_set == {"SKILL"}),
            )
        )

    return records
