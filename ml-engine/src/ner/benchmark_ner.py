"""Benchmark fine-tuned BERT NER vs GLiNER + Regex on unseen Kaggle test set & real resumes."""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Dict, List

from src.ner.bio_align import records_to_word_bio, spans_to_word_bio
from src.ner.cleaner import clean_records
from src.ner.evaluate_ner import evaluate_bio_sequences
from src.ner.gliner_ner import GlinerResumeNER
from src.ner.bert_ner import BertResumeNER
from src.ner.loader import load_kaggle_ner_json
from src.ner.schema import DEFAULT_SCHEMA
from src.ner.splitter import stratified_split
from src.profile.extractor import build_candidate_profile
from src.profile.pdf_extractor import extract_text_from_file


def evaluate_gliner_on_test(gliner_model: GlinerResumeNER, test_records, max_docs: int = 98) -> Dict[str, object]:
    """Convert GLiNER spans into Kaggle BIO sequences and evaluate against test split."""
    test_bio = records_to_word_bio(test_records[:max_docs], DEFAULT_SCHEMA)
    pred_seqs: List[List[str]] = []
    gold_seqs: List[List[str]] = []

    t0 = time.perf_counter()
    for rec, ex in zip(test_records[:max_docs], test_bio):
        spans_pred = gliner_model.predict_entities(rec.text, map_to_kaggle=True)
        span_tuples = [(int(s["start"]), int(s["end"]), str(s["label"])) for s in spans_pred]
        _, _, _, pred_tags = spans_to_word_bio(rec.text, span_tuples, DEFAULT_SCHEMA)
        # Align lengths in case whitespace splitting matches identically
        pred_lbls = [DEFAULT_SCHEMA.id2label[t] for t in pred_tags]
        gold_lbls = [DEFAULT_SCHEMA.id2label[t] for t in ex.bio_tags]
        n = min(len(pred_lbls), len(gold_lbls))
        pred_seqs.append(pred_lbls[:n])
        gold_seqs.append(gold_lbls[:n])
    elapsed = time.perf_counter() - t0

    metrics = evaluate_bio_sequences(pred_seqs, gold_seqs)
    metrics["eval_seconds"] = round(elapsed, 2)
    metrics["docs_per_sec"] = round(len(test_bio) / max(elapsed, 1e-6), 2)
    return metrics


def main() -> None:
    raw = load_kaggle_ner_json("data/raw/train.json")
    cleaned, _ = clean_records(raw, include_only_skill_docs=False)
    _, _, test_recs = stratified_split(cleaned, 0.80, 0.10, seed=42)

    results: Dict[str, object] = {}

    bert_dir = Path("models/bert_resume_ner_v2")
    if not bert_dir.exists():
        bert_dir = Path("models/bert_resume_ner")
    bert_ner = None
    if bert_dir.exists():
        print(f"Evaluating fine-tuned BERT NER ({bert_dir}) ...")
        bert_ner = BertResumeNER(bert_dir)
        bert_report = json.loads((bert_dir / "eval_report.json").read_text(encoding="utf-8"))
        results["bert_test_metrics"] = bert_report["test_metrics"]

    print("Evaluating GLiNER (urchade/gliner_small-v2.1) + Regex ...")
    gliner_ner = GlinerResumeNER("urchade/gliner_small-v2.1", threshold=0.28)
    results["gliner_kaggle_test_metrics"] = evaluate_gliner_on_test(gliner_ner, test_recs)

    # Qualitative comparison on the uploaded sample resume (Jerold Pollich / Image_83.pdf)
    sample_txt = extract_text_from_file("data/raw/sample_resume.json")["text"]
    sample_comparison = {}
    if bert_ner is not None:
        t0 = time.perf_counter()
        bp = build_candidate_profile(sample_txt, bert_ner, "sample", "sample_resume.json", "bert")
        sample_comparison["bert"] = {
            "latency_sec": round(time.perf_counter() - t0, 3),
            "name": bp.name,
            "emails": bp.emails,
            "phones": bp.phones,
            "years_of_experience": bp.years_of_experience,
            "designations": bp.designations,
            "companies": bp.companies,
            "degrees": bp.degrees,
            "colleges": bp.colleges,
            "locations": bp.locations,
            "skills": bp.skills[:25],
        }

    t0 = time.perf_counter()
    gp = build_candidate_profile(sample_txt, gliner_ner, "sample", "sample_resume.json", "gliner")
    sample_comparison["gliner_plus_regex"] = {
        "latency_sec": round(time.perf_counter() - t0, 3),
        "name": gp.name,
        "emails": gp.emails,
        "phones": gp.phones,
        "years_of_experience": gp.years_of_experience,
        "designations": gp.designations,
        "companies": gp.companies,
        "degrees": gp.degrees,
        "colleges": gp.colleges,
        "locations": gp.locations,
        "skills": gp.skills[:25],
    }

    results["sample_resume_comparison"] = sample_comparison
    out_path = Path("models/ner_benchmark.json")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
