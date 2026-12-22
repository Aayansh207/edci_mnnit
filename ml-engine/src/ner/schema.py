"""Step 2: NER label ontology and BIO schema definitions."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List


# Preserve the 14 ontology labels from nerdataset_kaggle
KAGGLE_ENTITY_LABELS: List[str] = [
    "SKILL",
    "DESIGNATION",
    "LOCATION",
    "EXPERIENCE",
    "PERSON",
    "EDUCATION",
    "EXPERTISE",
    "EMAIL",
    "COMPANY",
    "COLLABORATION",
    "LANGUAGE",
    "ACTION",
    "CERTIFICATION",
    "OTHER",
]


@dataclass(frozen=True)
class LabelSchema:
    entity_labels: List[str]
    bio_labels: List[str]
    label2id: Dict[str, int]
    id2label: Dict[int, str]

    @property
    def num_labels(self) -> int:
        return len(self.bio_labels)


def build_bio_schema(entity_labels: List[str] | None = None) -> LabelSchema:
    """Build deterministic O + B-/I- BIO label mappings."""
    entities = list(entity_labels or KAGGLE_ENTITY_LABELS)
    bio_labels = ["O"]
    for ent in entities:
        bio_labels.append(f"B-{ent}")
        bio_labels.append(f"I-{ent}")
    label2id = {label: idx for idx, label in enumerate(bio_labels)}
    id2label = {idx: label for idx, label in enumerate(bio_labels)}
    return LabelSchema(
        entity_labels=entities,
        bio_labels=bio_labels,
        label2id=label2id,
        id2label=id2label,
    )


DEFAULT_SCHEMA = build_bio_schema(KAGGLE_ENTITY_LABELS)
