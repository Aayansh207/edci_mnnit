"""Detailed audit of the 988 multi-entity records vs 4972 only-SKILL records."""

import json
import re
from collections import Counter, defaultdict
from pathlib import Path


def main() -> None:
    data = json.loads(Path("data/raw/train.json").read_text(encoding="utf-8"))
    multi = [r for r in data if set(a[2] for a in r["annotations"]) != {"SKILL"}]

    indeed_docs = [r for r in multi if "indeed.com/r/" in r["text"]]
    http_indeed = [r for r in multi if "httpwwwindeedcomr" in r["text"]]
    other_docs = [
        r
        for r in multi
        if "indeed.com/r/" not in r["text"] and "httpwwwindeedcomr" not in r["text"]
    ]

    print(f"Multi-entity total : {len(multi)}")
    print(f"  indeed.com/r/    : {len(indeed_docs)}")
    print(f"  httpwwwindeedcomr: {len(http_indeed)}")
    print(f"  other_docs       : {len(other_docs)}")

    for name, grp in [
        ("indeed.com/r/", indeed_docs),
        ("httpwwwindeedcomr", http_indeed),
        ("other_docs", other_docs),
    ]:
        c = Counter()
        wlen_gt5 = Counter()
        for r in grp:
            txt = r["text"]
            for s, e, l in r["annotations"]:
                c[l] += 1
                if len(txt[s:e].split()) > 5:
                    wlen_gt5[l] += 1
        print(f"\n[{name}] n={len(grp)}")
        for l, cnt in c.most_common():
            print(f"  {l:<15} {cnt:>6}  (wlen>5: {wlen_gt5[l]})")

    # Show 3 examples from each group
    for name, grp in [
        ("indeed.com/r/", indeed_docs),
        ("httpwwwindeedcomr", http_indeed),
        ("other_docs", other_docs),
    ]:
        print(f"\n=== Sample from {name} ===")
        r = grp[0]
        txt = r["text"]
        print("Text[:200]:", repr(txt[:200]))
        by_lbl = defaultdict(list)
        for s, e, l in r["annotations"]:
            if len(by_lbl[l]) < 3:
                by_lbl[l].append(txt[s:e][:60])
        for l, exs in sorted(by_lbl.items()):
            print(f"  {l:<15}: {exs}")


if __name__ == "__main__":
    main()
