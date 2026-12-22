"""Step 1: Deep inspection of the Kaggle Resume NER dataset."""

from __future__ import annotations

import json
import re
from collections import Counter, defaultdict
from pathlib import Path


DATA_PATH = Path("data/raw/train.json")


def inspect_dataset(path: Path = DATA_PATH) -> dict:
    with path.open("r", encoding="utf-8") as f:
        records = json.load(f)

    total_docs = len(records)
    only_skill_docs = []
    multi_entity_docs = []
    label_counts = Counter()
    multi_label_counts = Counter()
    only_skill_word_lens = Counter()
    multi_skill_word_lens = Counter()
    overlap_pairs_only_skill = Counter()
    overlap_pairs_multi = Counter()

    for idx, rec in enumerate(records):
        text = rec.get("text", "")
        anns = rec.get("annotations", [])
        valid = []
        lbls = set()
        for a in anns:
            if len(a) < 3:
                continue
            s, e, lbl = a[0], a[1], a[2]
            if not isinstance(s, int) or not isinstance(e, int) or s < 0 or e > len(text) or s >= e:
                continue
            valid.append((s, e, lbl))
            lbls.add(lbl)
            label_counts[lbl] += 1

        is_only_skill = lbls == {"SKILL"}
        if is_only_skill:
            only_skill_docs.append((idx, text, valid))
        else:
            multi_entity_docs.append((idx, text, valid))
            for _, _, lbl in valid:
                multi_label_counts[lbl] += 1

        for s, e, lbl in valid:
            if lbl == "SKILL":
                wlen = len(text[s:e].split())
                bucket = str(wlen) if wlen <= 4 else ("5-10" if wlen <= 10 else ">10")
                if is_only_skill:
                    only_skill_word_lens[bucket] += 1
                else:
                    multi_skill_word_lens[bucket] += 1

        valid.sort(key=lambda x: (x[0], x[1]))
        for i in range(len(valid)):
            for j in range(i + 1, len(valid)):
                if valid[j][0] < valid[i][1]:
                    pair = tuple(sorted((valid[i][2], valid[j][2])))
                    if is_only_skill:
                        overlap_pairs_only_skill[pair] += 1
                    else:
                        overlap_pairs_multi[pair] += 1
                else:
                    break

    print(f"Total records       : {total_docs}")
    print(f"Only-SKILL records  : {len(only_skill_docs)}")
    print(f"Multi-entity records: {len(multi_entity_docs)}")
    print("\nOverall label counts:")
    for k, v in label_counts.most_common():
        print(f"  {k:<15} {v:>7}")

    print("\nMulti-entity subset label counts (n=%d):" % len(multi_entity_docs))
    for k, v in multi_label_counts.most_common():
        print(f"  {k:<15} {v:>7}")

    print("\nSKILL word-length distribution (only-SKILL docs):", dict(only_skill_word_lens))
    print("SKILL word-length distribution (multi-entity docs):", dict(multi_skill_word_lens))
    print("\nOverlap pairs in only-SKILL docs:", dict(overlap_pairs_only_skill))
    print("Overlap pairs in multi-entity docs:", dict(overlap_pairs_multi.most_common(10)))

    print("\n--- Sample only-SKILL spans (doc 0 & doc 50) ---")
    for sample_i in [0, 50]:
        if sample_i < len(only_skill_docs):
            _, txt, spans = only_skill_docs[sample_i]
            sample_spans = [txt[s:e] for s, e, _ in spans[:20]]
            print(f"  only_skill[{sample_i}] total_anns={len(spans)} | text[:160]={txt[:160]!r}")
            print(f"    first 20 spans: {sample_spans}")

    print("\n--- Multi-entity source breakdown ---")
    indeed_docs = [d for d in multi_entity_docs if "indeed.com/r/" in d[1]]
    other_docs = [d for d in multi_entity_docs if "indeed.com/r/" not in d[1]]
    print(f"  With indeed.com/r/ (Dataturks-style): {len(indeed_docs)}")
    print(f"  Without indeed.com/r/               : {len(other_docs)}")

    for grp_name, grp in [("indeed_style", indeed_docs), ("other_multi", other_docs)]:
        c = Counter()
        for _, _, spans in grp:
            for _, _, l in spans:
                c[l] += 1
        print(f"  {grp_name} labels: {dict(c)}")

    for i in [0, 50, 200, 500]:
        if i < len(other_docs):
            _, txt, spans = other_docs[i]
            print(f"\n  other_multi[{i}] len={len(txt)}, anns={len(spans)}, text[:160]={txt[:160]!r}")
            print("    first 10 spans:", [(txt[s:e][:60], l) for s, e, l in spans[:10]])

    # Check common noisy SKILL words in only_skill_docs
    sk_counter = Counter()
    for _, txt, spans in only_skill_docs[:1000]:
        for s, e, _ in spans:
            sk_counter[txt[s:e].strip().lower()] += 1
    print("\nTop 30 most frequent SKILL spans in first 1000 only-SKILL docs:")
    for term, cnt in sk_counter.most_common(30):
        print(f"  {cnt:>5} : {term!r}")

    return {
        "total_docs": total_docs,
        "only_skill_docs": len(only_skill_docs),
        "multi_entity_docs": len(multi_entity_docs),
    }


if __name__ == "__main__":
    inspect_dataset()
