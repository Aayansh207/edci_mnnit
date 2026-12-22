"""Step 7: Reproducible stratified document-level Train / Val / Test split (80/10/10)."""

from __future__ import annotations

import random
from collections import defaultdict
from typing import Dict, List, Sequence, Tuple

from src.ner.loader import RawResumeRecord


def stratified_split(
    records: Sequence[RawResumeRecord],
    train_ratio: float = 0.80,
    val_ratio: float = 0.10,
    seed: int = 42,
) -> Tuple[List[RawResumeRecord], List[RawResumeRecord], List[RawResumeRecord]]:
    """Split records at document level stratified by source_tag so test stays strictly unseen."""
    assert 0.0 < train_ratio < 1.0
    assert 0.0 < val_ratio < 1.0
    assert train_ratio + val_ratio < 1.0

    rng = random.Random(seed)
    buckets: Dict[str, List[RawResumeRecord]] = defaultdict(list)
    for rec in records:
        buckets[rec.source_tag].append(rec)

    train, val, test = [], [], []
    for tag, grp in sorted(buckets.items()):
        items = list(grp)
        rng.shuffle(items)
        n = len(items)
        n_train = max(1, int(round(n * train_ratio)))
        n_val = max(1, int(round(n * val_ratio)))
        if n_train + n_val >= n and n >= 3:
            n_train = n - 2
            n_val = 1
        train.extend(items[:n_train])
        val.extend(items[n_train : n_train + n_val])
        test.extend(items[n_train + n_val :])

    rng.shuffle(train)
    rng.shuffle(val)
    rng.shuffle(test)
    return train, val, test
