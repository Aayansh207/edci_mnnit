"""Steps 8–14: BERT Resume NER training, document-level evaluation, and inference."""

from __future__ import annotations

import argparse
import copy
import json
import random
import re
from collections import Counter
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Dict, List, Sequence, Tuple

import numpy as np
import torch
import torch.nn as nn
from torch.optim import AdamW
from torch.utils.data import Dataset as TorchDataset
from transformers import (
    AutoModelForTokenClassification,
    AutoTokenizer,
    DataCollatorForTokenClassification,
    Trainer,
    TrainingArguments,
    get_cosine_schedule_with_warmup,
)

from src.ner.bio_align import (
    WordBIOExample,
    align_labels_with_tokenizer,
    chunk_word_bio_examples,
    records_to_word_bio,
)
from src.ner.cleaner import clean_records
from src.ner.evaluate_ner import bio_to_spans, collect_error_examples, evaluate_bio_sequences
from src.ner.loader import load_kaggle_ner_json
from src.ner.schema import DEFAULT_SCHEMA, LabelSchema, build_bio_schema
from src.ner.splitter import stratified_split


@dataclass
class TrainConfig:
    data_path: str = "data/raw/train.json"
    model_name: str = "dslim/bert-base-NER"
    output_dir: str = "models/bert_resume_ner"
    max_length: int = 384
    chunk_words: int = 200
    stride_words: int = 50
    batch_size: int = 8
    grad_accum: int = 2
    epochs: int = 8
    lr_enc: float = 3e-5
    lr_clf: float = 6e-5
    weight_decay: float = 0.01
    warmup_ratio: float = 0.08
    weight_exp: float = 0.35
    max_class_weight: float = 5.0
    label_smoothing: float = 0.05
    freeze_lower_layers: int = 2
    patience: int = 3
    seed: int = 42
    include_only_skill_docs: int = 0
    clean_core_ontology: bool = False
    sanity: bool = False


def set_seed(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)


class TokenizedNERDataset(TorchDataset):
    """Lightweight PyTorch Dataset for tokenized NER chunks."""

    def __init__(self, tokenized_dict: Dict[str, List]):
        self.input_ids = tokenized_dict["input_ids"]
        self.attention_mask = tokenized_dict["attention_mask"]
        self.labels = tokenized_dict["labels"]
        self.token_type_ids = tokenized_dict.get("token_type_ids")

    def __len__(self) -> int:
        return len(self.input_ids)

    def __getitem__(self, idx: int) -> Dict[str, List[int]]:
        item = {
            "input_ids": self.input_ids[idx],
            "attention_mask": self.attention_mask[idx],
            "labels": self.labels[idx],
        }
        if self.token_type_ids is not None:
            item["token_type_ids"] = self.token_type_ids[idx]
        return item


def compute_class_weights(
    tokenized_train: TokenizedNERDataset,
    num_labels: int,
    weight_exp: float,
    max_weight: float,
    device: torch.device,
) -> torch.Tensor:
    counts: Counter[int] = Counter()
    for row in tokenized_train:
        for lbl in row["labels"]:
            if lbl != -100:
                counts[int(lbl)] += 1
    total = max(1, sum(counts.values()))
    weights: List[float] = []
    for idx in range(num_labels):
        c = max(counts.get(idx, 1), 1)
        w = min((total / (num_labels * c)) ** weight_exp, max_weight)
        weights.append(float(w))
    return torch.tensor(weights, dtype=torch.float32, device=device)


def build_bert_model(
    model_name: str,
    schema: LabelSchema,
    freeze_lower_layers: int,
    device: torch.device,
):
    model = AutoModelForTokenClassification.from_pretrained(
        model_name,
        num_labels=schema.num_labels,
        id2label=schema.id2label,
        label2id=schema.label2id,
        ignore_mismatched_sizes=True,
        classifier_dropout=0.20,
    ).to(device)

    if freeze_lower_layers > 0 and hasattr(model, "bert"):
        for p in model.bert.embeddings.parameters():
            p.requires_grad = False
        for layer_idx in range(freeze_lower_layers):
            prefix = f"encoder.layer.{layer_idx}."
            for name, p in model.bert.named_parameters():
                if prefix in name:
                    p.requires_grad = False
    return model


@torch.no_grad()
def predict_word_probs_stitched(
    model,
    tokenizer,
    words: Sequence[str],
    device: torch.device,
    chunk_words: int = 200,
    stride_words: int = 50,
    max_length: int = 384,
    num_labels: int = DEFAULT_SCHEMA.num_labels,
) -> np.ndarray:
    """Run sliding-window BERT inference across all words of a document without truncation."""
    n_words = len(words)
    if n_words == 0:
        return np.zeros((0, num_labels), dtype=np.float64)

    probs_sum = np.zeros((n_words, num_labels), dtype=np.float64)
    counts = np.zeros(n_words, dtype=np.float64)

    step = max(1, chunk_words - stride_words)
    model.eval()

    for start in range(0, n_words, step):
        end = min(n_words, start + chunk_words)
        chunk = list(words[start:end])
        enc = tokenizer(
            chunk,
            is_split_into_words=True,
            return_tensors="pt",
            truncation=True,
            max_length=max_length,
            padding=False,
        )
        word_ids = enc.word_ids(batch_index=0)
        enc_dev = {k: v.to(device) for k, v in enc.items()}
        logits = model(**enc_dev).logits[0]
        probs = torch.softmax(logits, dim=-1).cpu().numpy()

        seen_wids = set()
        for tok_idx, wid in enumerate(word_ids):
            if wid is None or wid in seen_wids:
                continue
            seen_wids.add(wid)
            global_wid = start + wid
            if global_wid < n_words:
                probs_sum[global_wid] += probs[tok_idx]
                counts[global_wid] += 1.0

        if end == n_words:
            break

    # Fallback uniform prob if any trailing word was clipped by max_length
    zero_mask = counts == 0
    counts[zero_mask] = 1.0
    probs_avg = probs_sum / counts[:, None]
    if np.any(zero_mask):
        probs_avg[zero_mask, 0] = 1.0
    return probs_avg


def evaluate_documents(
    model,
    tokenizer,
    examples: Sequence[WordBIOExample],
    device: torch.device,
    schema: LabelSchema = DEFAULT_SCHEMA,
    chunk_words: int = 200,
    stride_words: int = 50,
    max_length: int = 384,
) -> Tuple[Dict[str, object], List[List[str]], List[List[str]]]:
    """Evaluate exact document-level span Precision/Recall/F1 across full resumes."""
    pred_seqs: List[List[str]] = []
    gold_seqs: List[List[str]] = []

    for ex in examples:
        probs = predict_word_probs_stitched(
            model=model,
            tokenizer=tokenizer,
            words=ex.words,
            device=device,
            chunk_words=chunk_words,
            stride_words=stride_words,
            max_length=max_length,
            num_labels=schema.num_labels,
        )
        pred_ids = np.argmax(probs, axis=-1).tolist()
        pred_seqs.append([schema.id2label[i] for i in pred_ids])
        gold_seqs.append([schema.id2label[i] for i in ex.bio_tags])

    metrics = evaluate_bio_sequences(pred_seqs, gold_seqs)
    return metrics, pred_seqs, gold_seqs


class WeightedNERTrainer(Trainer):
    def __init__(self, class_weights: torch.Tensor, label_smoothing: float, custom_opt, custom_sched, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._class_weights = class_weights
        self._label_smoothing = label_smoothing
        self._custom_opt = custom_opt
        self._custom_sched = custom_sched

    def create_optimizer_and_scheduler(self, num_training_steps: int):
        self.optimizer = self._custom_opt
        self.lr_scheduler = self._custom_sched

    def compute_loss(self, model, inputs, return_outputs=False, **kwargs):
        labels = inputs.pop("labels")
        outputs = model(**inputs)
        loss_fn = nn.CrossEntropyLoss(
            weight=self._class_weights,
            ignore_index=-100,
            label_smoothing=self._label_smoothing,
        )
        loss = loss_fn(outputs.logits.view(-1, outputs.logits.size(-1)), labels.view(-1))
        return (loss, outputs) if return_outputs else loss


def run_training(cfg: TrainConfig) -> Dict[str, object]:
    set_seed(cfg.seed)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    out_dir = Path(cfg.output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    print(f"Device: {device}" + (f" ({torch.cuda.get_device_name(0)})" if device.type == "cuda" else ""))

    raw_records = load_kaggle_ner_json(cfg.data_path)
    if cfg.clean_core_ontology:
        # Step 13 refinement: map EXPERTISE -> SKILL and drop noisy catch-all labels (OTHER, ACTION, COLLABORATION)
        core_labels = [
            "SKILL", "DESIGNATION", "LOCATION", "EXPERIENCE", "PERSON",
            "EDUCATION", "EMAIL", "COMPANY", "CERTIFICATION", "LANGUAGE",
        ]
        schema = build_bio_schema(core_labels)
        remapped = []
        for r in raw_records:
            new_anns = []
            for s, e, lbl in r.annotations:
                if lbl == "EXPERTISE":
                    new_anns.append((s, e, "SKILL"))
                elif lbl in core_labels:
                    new_anns.append((s, e, lbl))
            if new_anns:
                r_copy = copy.copy(r)
                r_copy.annotations = new_anns
                remapped.append(r_copy)
        multi_records, clean_rep = clean_records(remapped, allowed_labels=set(core_labels), include_only_skill_docs=False)
        cfg.weight_exp = 0.15
        cfg.max_class_weight = 2.5
        cfg.freeze_lower_layers = 0
    else:
        schema = DEFAULT_SCHEMA
        multi_records, clean_rep = clean_records(raw_records, include_only_skill_docs=False)

    print(f"Cleaned multi-entity docs: {len(multi_records)} | spans_out={clean_rep.spans_out} | labels={len(schema.entity_labels)}")

    train_recs, val_recs, test_recs = stratified_split(multi_records, 0.80, 0.10, seed=cfg.seed)

    if cfg.include_only_skill_docs > 0 and not cfg.sanity:
        only_skill_all, _ = clean_records(
            [r for r in raw_records if r.is_only_skill],
            include_only_skill_docs=True,
            max_skill_len_words=5,
        )
        rng = random.Random(cfg.seed)
        rng.shuffle(only_skill_all)
        extra = only_skill_all[: cfg.include_only_skill_docs]
        train_recs = train_recs + extra
        rng.shuffle(train_recs)
        print(f"Added {len(extra)} cleaned only-SKILL docs to train (total train={len(train_recs)})")

    if cfg.sanity:
        train_recs = train_recs[:16]
        val_recs = val_recs[:8]
        test_recs = test_recs[:8]
        cfg.epochs = 2
        print("SANITY MODE: train=16, val=8, test=8, epochs=2")

    train_bio = records_to_word_bio(train_recs, schema)
    val_bio = records_to_word_bio(val_recs, schema)
    test_bio = records_to_word_bio(test_recs, schema)

    train_chunks = chunk_word_bio_examples(train_bio, cfg.chunk_words, cfg.stride_words, schema)
    val_chunks = chunk_word_bio_examples(val_bio, cfg.chunk_words, 0, schema)

    tokenizer = AutoTokenizer.from_pretrained(cfg.model_name)

    train_tok_dict = align_labels_with_tokenizer(
        {
            "tokens": [c["tokens"] for c in train_chunks],
            "ner_tags": [c["ner_tags"] for c in train_chunks],
        },
        tokenizer=tokenizer,
        max_length=cfg.max_length,
        schema=schema,
    )
    val_tok_dict = align_labels_with_tokenizer(
        {
            "tokens": [c["tokens"] for c in val_chunks],
            "ner_tags": [c["ner_tags"] for c in val_chunks],
        },
        tokenizer=tokenizer,
        max_length=cfg.max_length,
        schema=schema,
    )
    ds_train = TokenizedNERDataset(train_tok_dict)
    ds_val_chunks = TokenizedNERDataset(val_tok_dict)

    class_weights = compute_class_weights(
        ds_train, schema.num_labels, cfg.weight_exp, cfg.max_class_weight, device
    )
    model = build_bert_model(cfg.model_name, schema, cfg.freeze_lower_layers, device)

    no_decay = {"bias", "LayerNorm.weight"}
    clf_params = [(n, p) for n, p in model.named_parameters() if p.requires_grad and "classifier" in n]
    enc_params = [(n, p) for n, p in model.named_parameters() if p.requires_grad and "classifier" not in n]
    param_groups = [
        {"params": [p for n, p in enc_params if not any(x in n for x in no_decay)], "lr": cfg.lr_enc, "weight_decay": cfg.weight_decay},
        {"params": [p for n, p in enc_params if any(x in n for x in no_decay)], "lr": cfg.lr_enc, "weight_decay": 0.0},
        {"params": [p for n, p in clf_params if not any(x in n for x in no_decay)], "lr": cfg.lr_clf, "weight_decay": cfg.weight_decay},
        {"params": [p for n, p in clf_params if any(x in n for x in no_decay)], "lr": cfg.lr_clf, "weight_decay": 0.0},
    ]
    steps_per_ep = max(1, len(ds_train) // (cfg.batch_size * cfg.grad_accum))
    total_steps = steps_per_ep * cfg.epochs
    warmup_steps = max(1, int(cfg.warmup_ratio * total_steps))
    optimizer = AdamW(param_groups, eps=1e-8)
    scheduler = get_cosine_schedule_with_warmup(optimizer, warmup_steps, total_steps)

    # Train in one clean Trainer run with document-level stitched val evaluation per epoch
    use_bf16 = device.type == "cuda" and torch.cuda.is_bf16_supported()
    use_fp16 = device.type == "cuda" and not use_bf16

    training_args = TrainingArguments(
        output_dir=str(out_dir / "checkpoints"),
        num_train_epochs=cfg.epochs,
        per_device_train_batch_size=cfg.batch_size,
        per_device_eval_batch_size=16,
        gradient_accumulation_steps=cfg.grad_accum,
        weight_decay=cfg.weight_decay,
        logging_steps=max(1, steps_per_ep // 2),
        eval_strategy="epoch",
        save_strategy="no",
        report_to="none",
        bf16=use_bf16,
        fp16=use_fp16,
        max_grad_norm=1.0,
        dataloader_num_workers=0,
        seed=cfg.seed,
    )

    state_tracker = {"best_val_f1": -1.0, "best_state": None, "no_improve": 0, "history": []}

    class FullDocEvalTrainer(WeightedNERTrainer):
        def evaluate(self, eval_dataset=None, ignore_keys=None, metric_key_prefix="eval"):
            val_metrics, _, _ = evaluate_documents(
                self.model, tokenizer, val_bio, device, schema,
                cfg.chunk_words, cfg.stride_words, cfg.max_length,
            )
            vf1 = float(val_metrics["f1"])
            vp = float(val_metrics["precision"])
            vr = float(val_metrics["recall"])
            vacc = float(val_metrics["token_accuracy"])
            tr_loss = next(
                (float(e["loss"]) for e in reversed(self.state.log_history) if "loss" in e),
                0.0,
            )
            ep = round(float(self.state.epoch or 0.0), 2)
            state_tracker["history"].append({
                "epoch": ep,
                "train_loss": round(tr_loss, 4),
                "val_f1": vf1,
                "val_precision": vp,
                "val_recall": vr,
                "val_token_acc": vacc,
            })
            print(
                f"Epoch {ep:>4} | loss={tr_loss:.4f} | val_F1={vf1:.4f} "
                f"P={vp:.4f} R={vr:.4f} acc={vacc:.4f}"
            )
            if vf1 > state_tracker["best_val_f1"] + 1e-4:
                state_tracker["best_val_f1"] = vf1
                state_tracker["best_state"] = copy.deepcopy(self.model.state_dict())
                state_tracker["no_improve"] = 0
            else:
                state_tracker["no_improve"] += 1
                if state_tracker["no_improve"] >= cfg.patience:
                    print(f"Early stopping at epoch {ep} (best val F1={state_tracker['best_val_f1']:.4f})")
                    self.control.should_training_stop = True

            return {
                f"{metric_key_prefix}_loss": tr_loss,
                f"{metric_key_prefix}_f1": vf1,
                f"{metric_key_prefix}_precision": vp,
                f"{metric_key_prefix}_recall": vr,
            }

    trainer = FullDocEvalTrainer(
        class_weights=class_weights,
        label_smoothing=cfg.label_smoothing,
        custom_opt=optimizer,
        custom_sched=scheduler,
        model=model,
        args=training_args,
        train_dataset=ds_train,
        eval_dataset=ds_val_chunks,
        processing_class=tokenizer,
        data_collator=DataCollatorForTokenClassification(tokenizer=tokenizer),
    )
    trainer.train()

    best_val_f1 = state_tracker["best_val_f1"]
    best_state = state_tracker["best_state"]
    history = state_tracker["history"]

    if best_state is not None:
        model.load_state_dict(best_state)

    val_metrics, _, _ = evaluate_documents(
        model, tokenizer, val_bio, device, schema,
        cfg.chunk_words, cfg.stride_words, cfg.max_length,
    )
    test_metrics, test_preds, test_golds = evaluate_documents(
        model, tokenizer, test_bio, device, schema,
        cfg.chunk_words, cfg.stride_words, cfg.max_length,
    )
    error_report = collect_error_examples(
        [ex.words for ex in test_bio], test_preds, test_golds, max_examples=30
    )

    print(f"\n=== TEST SET EVALUATION (n={len(test_bio)} unseen docs) ===")
    print(f"Overall: F1={test_metrics['f1']:.4f} | P={test_metrics['precision']:.4f} | R={test_metrics['recall']:.4f} | TokAcc={test_metrics['token_accuracy']:.4f}")
    print("Per-entity metrics:")
    for ent, m in sorted(test_metrics["per_entity"].items(), key=lambda kv: -kv[1]["f1"]):
        print(f"  {ent:<15} F1={m['f1']:.4f}  P={m['precision']:.4f}  R={m['recall']:.4f}  (support={m['support']})")

    if not cfg.sanity:
        model.save_pretrained(out_dir)
        tokenizer.save_pretrained(out_dir)

    summary = {
        "config": asdict(cfg),
        "split_sizes": {"train_docs": len(train_bio), "train_chunks": len(ds_train), "val_docs": len(val_bio), "test_docs": len(test_bio)},
        "history": history,
        "best_val_f1": best_val_f1,
        "val_metrics": val_metrics,
        "test_metrics": test_metrics,
        "error_analysis": error_report,
    }
    (out_dir / "eval_report.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"Saved report -> {out_dir / 'eval_report.json'}")
    return summary


class BertResumeNER:
    """Loaded BERT NER predictor for full-resume entity extraction."""

    def __init__(self, model_dir: str | Path = "models/bert_resume_ner", device: str | None = None):
        self.model_dir = Path(model_dir)
        self.device = torch.device(device or ("cuda" if torch.cuda.is_available() else "cpu"))
        self.tokenizer = AutoTokenizer.from_pretrained(str(self.model_dir))
        self.model = AutoModelForTokenClassification.from_pretrained(str(self.model_dir)).to(self.device)
        self.model.eval()
        self.id2label = {int(k): v for k, v in self.model.config.id2label.items()}

    def predict_entities(self, text: str, conf_threshold: float = 0.45) -> List[Dict[str, object]]:
        word_matches = list(re.finditer(r"\S+", text))
        if not word_matches:
            return []
        words = [m.group() for m in word_matches]
        probs = predict_word_probs_stitched(
            model=self.model,
            tokenizer=self.tokenizer,
            words=words,
            device=self.device,
            num_labels=len(self.id2label),
        )
        pred_ids = np.argmax(probs, axis=-1)
        max_probs = np.max(probs, axis=-1)

        tags = []
        for idx, (pid, prob) in enumerate(zip(pred_ids, max_probs)):
            lbl = self.id2label[int(pid)]
            if lbl != "O" and prob < conf_threshold:
                tags.append("O")
            else:
                tags.append(lbl)

        spans = bio_to_spans(tags)
        results: List[Dict[str, object]] = []
        for ent_type, s_idx, e_idx in spans:
            char_start = word_matches[s_idx].start()
            char_end = word_matches[e_idx - 1].end()
            span_text = text[char_start:char_end].strip(" ,;:|•●▪")
            if len(span_text) < 2 and ent_type != "SKILL":
                continue
            conf = float(np.mean(max_probs[s_idx:e_idx]))
            results.append(
                {
                    "text": span_text,
                    "label": ent_type,
                    "start": char_start,
                    "end": char_end,
                    "score": round(conf, 4),
                }
            )
        return results


def main() -> None:
    parser = argparse.ArgumentParser(description="Train and evaluate BERT Resume NER")
    parser.add_argument("--sanity", action="store_true", help="Run small sanity check (16 docs, 2 epochs)")
    parser.add_argument("--epochs", type=int, default=8)
    parser.add_argument("--batch-size", type=int, default=8)
    parser.add_argument("--output-dir", type=str, default="models/bert_resume_ner")
    parser.add_argument("--include-only-skill-docs", type=int, default=0)
    parser.add_argument("--clean-core-ontology", action="store_true", help="Step 13: drop noisy OTHER/ACTION/COLLABORATION & map EXPERTISE->SKILL")
    args = parser.parse_args()

    cfg = TrainConfig(
        epochs=args.epochs,
        batch_size=args.batch_size,
        output_dir=args.output_dir,
        include_only_skill_docs=args.include_only_skill_docs,
        clean_core_ontology=args.clean_core_ontology,
        sanity=args.sanity,
    )
    run_training(cfg)


if __name__ == "__main__":
    main()
