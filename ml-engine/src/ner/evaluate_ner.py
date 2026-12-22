"""Step 11 & 12: Exact entity-level seqeval evaluation and error confusion analysis."""

from __future__ import annotations

from collections import Counter, defaultdict
from typing import Dict, List, Sequence, Tuple


def bio_to_spans(tags: Sequence[str]) -> List[Tuple[str, int, int]]:
    """Extract exact (entity_type, start_idx, end_idx_exclusive) spans from BIO tag sequence."""
    spans: List[Tuple[str, int, int]] = []
    cur_type: str | None = None
    cur_start: int = -1

    for idx, tag in enumerate(tags):
        if tag == "O" or "-" not in tag:
            if cur_type is not None:
                spans.append((cur_type, cur_start, idx))
                cur_type = None
            continue

        prefix, ent_type = tag.split("-", 1)
        if prefix == "B":
            if cur_type is not None:
                spans.append((cur_type, cur_start, idx))
            cur_type = ent_type
            cur_start = idx
        elif prefix == "I":
            if cur_type == ent_type:
                continue
            if cur_type is not None:
                spans.append((cur_type, cur_start, idx))
            cur_type = ent_type
            cur_start = idx
        else:
            if cur_type is not None:
                spans.append((cur_type, cur_start, idx))
                cur_type = None

    if cur_type is not None:
        spans.append((cur_type, cur_start, len(tags)))
    return spans


def evaluate_bio_sequences(
    pred_sequences: Sequence[Sequence[str]],
    gold_sequences: Sequence[Sequence[str]],
) -> Dict[str, object]:
    """Compute strict span-level Precision, Recall, F1 (overall & per-entity) plus token accuracy."""
    tp_by_type: Counter[str] = Counter()
    fp_by_type: Counter[str] = Counter()
    fn_by_type: Counter[str] = Counter()

    tok_correct = 0
    tok_total = 0

    for preds, golds in zip(pred_sequences, gold_sequences):
        for p, g in zip(preds, golds):
            tok_total += 1
            if p == g:
                tok_correct += 1

        pred_spans = set(bio_to_spans(preds))
        gold_spans = set(bio_to_spans(golds))

        for ent_type, s, e in pred_spans & gold_spans:
            tp_by_type[ent_type] += 1
        for ent_type, s, e in pred_spans - gold_spans:
            fp_by_type[ent_type] += 1
        for ent_type, s, e in gold_spans - pred_spans:
            fn_by_type[ent_type] += 1

    all_types = sorted(set(tp_by_type) | set(fp_by_type) | set(fn_by_type))
    per_entity: Dict[str, Dict[str, float | int]] = {}
    tot_tp = sum(tp_by_type.values())
    tot_fp = sum(fp_by_type.values())
    tot_fn = sum(fn_by_type.values())

    for ent in all_types:
        tp = tp_by_type[ent]
        fp = fp_by_type[ent]
        fn = fn_by_type[ent]
        p = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        r = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * p * r / (p + r)) if (p + r) > 0 else 0.0
        per_entity[ent] = {
            "precision": round(p, 4),
            "recall": round(r, 4),
            "f1": round(f1, 4),
            "support": tp + fn,
            "tp": tp,
            "fp": fp,
            "fn": fn,
        }

    overall_p = tot_tp / (tot_tp + tot_fp) if (tot_tp + tot_fp) > 0 else 0.0
    overall_r = tot_tp / (tot_tp + tot_fn) if (tot_tp + tot_fn) > 0 else 0.0
    overall_f1 = (
        2 * overall_p * overall_r / (overall_p + overall_r)
        if (overall_p + overall_r) > 0
        else 0.0
    )

    return {
        "precision": round(overall_p, 4),
        "recall": round(overall_r, 4),
        "f1": round(overall_f1, 4),
        "token_accuracy": round(tok_correct / tok_total if tok_total else 0.0, 4),
        "total_gold_spans": tot_tp + tot_fn,
        "total_pred_spans": tot_tp + tot_fp,
        "per_entity": per_entity,
    }


def collect_error_examples(
    words_list: Sequence[Sequence[str]],
    pred_sequences: Sequence[Sequence[str]],
    gold_sequences: Sequence[Sequence[str]],
    max_examples: int = 25,
) -> Dict[str, object]:
    """Identify entity type confusions (e.g., Gold: COMPANY -> Pred: SKILL) and false positives."""
    type_confusions: Counter[Tuple[str, str]] = Counter()
    false_positives: Counter[Tuple[str, str]] = Counter()
    false_negatives: Counter[Tuple[str, str]] = Counter()
    sample_mismatches: List[Dict[str, str]] = []

    for words, preds, golds in zip(words_list, pred_sequences, gold_sequences):
        pred_spans = bio_to_spans(preds)
        gold_spans = bio_to_spans(golds)

        matched_gold = set()
        for p_type, ps, pe in pred_spans:
            text_span = " ".join(words[ps:pe])
            overlapping_gold = [
                (g_type, gs, ge)
                for g_type, gs, ge in gold_spans
                if not (pe <= gs or ps >= ge)
            ]
            if not overlapping_gold:
                false_positives[(p_type, text_span)] += 1
                if len(sample_mismatches) < max_examples:
                    sample_mismatches.append(
                        {"kind": "FP", "text": text_span[:80], "gold": "O", "pred": p_type}
                    )
            else:
                for g_type, gs, ge in overlapping_gold:
                    matched_gold.add((g_type, gs, ge))
                    if g_type != p_type:
                        type_confusions[(g_type, p_type)] += 1
                        if len(sample_mismatches) < max_examples:
                            sample_mismatches.append(
                                {
                                    "kind": "TYPE_CONFUSION",
                                    "text": text_span[:80],
                                    "gold": g_type,
                                    "pred": p_type,
                                }
                            )

        for g_type, gs, ge in gold_spans:
            if (g_type, gs, ge) not in matched_gold:
                text_span = " ".join(words[gs:ge])
                false_negatives[(g_type, text_span)] += 1

    return {
        "top_type_confusions": [
            {"gold": g, "pred": p, "count": c}
            for (g, p), c in type_confusions.most_common(15)
        ],
        "top_false_positives": [
            {"pred": p, "text": t, "count": c}
            for (p, t), c in false_positives.most_common(15)
        ],
        "top_false_negatives": [
            {"gold": g, "text": t, "count": c}
            for (g, t), c in false_negatives.most_common(15)
        ],
        "sample_mismatches": sample_mismatches,
    }
