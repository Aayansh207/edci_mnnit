"""Step 18b: Train LambdaRank + LGBMRegressor, run held-out blend/ablation eval, save candidate_ranker.pkl."""

from __future__ import annotations

import json
import pickle
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np
from lightgbm import LGBMRanker, LGBMRegressor
from scipy.stats import spearmanr

from src.matching.embedder import SEMANTIC_SKILL_THRESHOLD, SemanticEmbedder, build_skill_threshold_benchmark
from src.matching.features import FEATURE_NAMES
from src.ranking.dataset_builder import DEFAULT_RANKING_DATA_DIR, RankingDatasetSplit, build_training_dataset

DEFAULT_RANKER_PATH = Path("models/ranker/candidate_ranker.pkl")
DEFAULT_EVAL_REPORT_PATH = Path("models/ranker/ranker_eval_report.json")


def _ndcg_at_k(y_true_rel: np.ndarray, y_pred: np.ndarray, k: int) -> float:
    order = np.argsort(-y_pred)[:k]
    gains = (2.0 ** y_true_rel[order] - 1.0)
    discounts = np.log2(np.arange(2, len(order) + 2))
    dcg = float(np.sum(gains / discounts))

    ideal_order = np.argsort(-y_true_rel)[:k]
    ideal_gains = (2.0 ** y_true_rel[ideal_order] - 1.0)
    idcg = float(np.sum(ideal_gains / np.log2(np.arange(2, len(ideal_order) + 2))))
    return dcg / idcg if idcg > 0 else 1.0


def _mrr(y_true_rel: np.ndarray, y_pred: np.ndarray, min_rel: int = 3) -> float:
    order = np.argsort(-y_pred)
    for rank_idx, idx in enumerate(order, start=1):
        if y_true_rel[idx] >= min_rel:
            return 1.0 / rank_idx
    return 0.0


def _evaluate_predictions(
    y_score_true: np.ndarray,
    y_rel_true: np.ndarray,
    y_pred_score: np.ndarray,
    groups: Sequence[int],
) -> Dict[str, float]:
    ndcg3, ndcg5, ndcg10, mrrs, rhos = [], [], [], [], []
    offset = 0
    for g in groups:
        yt_s = y_score_true[offset : offset + g]
        yt_r = y_rel_true[offset : offset + g]
        yp = y_pred_score[offset : offset + g]
        offset += g
        ndcg3.append(_ndcg_at_k(yt_r, yp, 3))
        ndcg5.append(_ndcg_at_k(yt_r, yp, 5))
        ndcg10.append(_ndcg_at_k(yt_r, yp, 10))
        mrrs.append(_mrr(yt_r, yp))
        rho = spearmanr(yt_s, yp).statistic
        if not np.isnan(rho):
            rhos.append(float(rho))

    rmse = float(np.sqrt(np.mean((y_score_true - y_pred_score) ** 2)))
    mae = float(np.mean(np.abs(y_score_true - y_pred_score)))
    ss_res = float(np.sum((y_score_true - y_pred_score) ** 2))
    ss_tot = float(np.sum((y_score_true - np.mean(y_score_true)) ** 2))
    r2 = 1.0 - ss_res / ss_tot if ss_tot > 0 else 0.0

    return {
        "ndcg_at_3": round(float(np.mean(ndcg3)), 4),
        "ndcg_at_5": round(float(np.mean(ndcg5)), 4),
        "ndcg_at_10": round(float(np.mean(ndcg10)), 4),
        "mrr": round(float(np.mean(mrrs)), 4),
        "spearman_rho": round(float(np.mean(rhos)) if rhos else 0.0, 4),
        "rmse": round(rmse, 3),
        "mae": round(mae, 3),
        "r2": round(r2, 4),
    }


def _fit_sigmoid_calibrator(raw_rank_scores: np.ndarray, y_score: np.ndarray) -> Tuple[float, float]:
    """Fit monotone logit(y/100) = slope * raw + intercept so LambdaRank logits map cleanly to 0..100."""
    p = np.clip(y_score / 100.0, 0.02, 0.98)
    logit_y = np.log(p / (1.0 - p))
    x = raw_rank_scores.astype(np.float64)
    if np.std(x) < 1e-8:
        return 1.0, 0.0
    slope, intercept = np.polyfit(x, logit_y, deg=1)
    slope = max(float(slope), 0.1)
    return float(slope), float(intercept)


def apply_rank_calibration(raw_scores: np.ndarray, slope: float, intercept: float) -> np.ndarray:
    """Convert raw LambdaRank margin logits monotonically to a 0..100 scale."""
    z = np.clip(slope * raw_scores + intercept, -20.0, 20.0)
    return (100.0 / (1.0 + np.exp(-z))).astype(np.float32)


def train_and_save_ranker(
    output_path: str | Path = DEFAULT_RANKER_PATH,
    eval_report_path: str | Path = DEFAULT_EVAL_REPORT_PATH,
    data_dir: Optional[str | Path] = DEFAULT_RANKING_DATA_DIR,
    num_jds: int = 120,
    candidates_per_jd: int = 20,
    seed: int = 42,
    embedder: Optional[SemanticEmbedder] = None,
) -> Dict[str, Any]:
    """Train LambdaRank + LGBMRegressor on Step 17 features, evaluate blend weights, and save pickle."""
    emb = embedder or SemanticEmbedder()
    split: RankingDatasetSplit = build_training_dataset(
        num_jds=num_jds,
        candidates_per_jd=candidates_per_jd,
        test_fraction=0.20,
        seed=seed,
        embedder=emb,
        semantic_threshold=SEMANTIC_SKILL_THRESHOLD,
        save_dir=data_dir,
    )

    regressor = LGBMRegressor(
        objective="regression",
        n_estimators=220,
        learning_rate=0.04,
        num_leaves=23,
        min_child_samples=15,
        subsample=0.85,
        colsample_bytree=0.85,
        random_state=seed,
        verbosity=-1,
    )
    regressor.fit(split.X_train, split.y_score_train)

    ranker = LGBMRanker(
        objective="lambdarank",
        n_estimators=220,
        learning_rate=0.04,
        num_leaves=23,
        min_child_samples=15,
        subsample=0.85,
        colsample_bytree=0.85,
        label_gain=[0, 1, 3, 7, 15],
        random_state=seed,
        verbosity=-1,
    )
    ranker.fit(split.X_train, split.y_rel_train, group=split.groups_train)

    train_rank_raw = ranker.predict(split.X_train)
    slope, intercept = _fit_sigmoid_calibrator(train_rank_raw, split.y_score_train)

    # Held-out test evaluation (zero JD overlap with train)
    test_reg = np.clip(regressor.predict(split.X_test), 0.0, 100.0)
    test_rank_raw = ranker.predict(split.X_test)
    test_rank_100 = apply_rank_calibration(test_rank_raw, slope, intercept)

    # Baseline 1: Exact skill match only (scaled 0..100)
    exact_baseline = split.X_test[:, FEATURE_NAMES.index("req_exact_match_ratio")] * 100.0
    exact_metrics = _evaluate_predictions(split.y_score_test, split.y_rel_test, exact_baseline, split.groups_test)

    # Blend weight ablation sweep: alpha * Regression + (1 - alpha) * LambdaRank
    blend_sweep: List[Dict[str, Any]] = []
    for alpha in [0.0, 0.30, 0.50, 0.70, 0.85, 1.0]:
        blended = alpha * test_reg + (1.0 - alpha) * test_rank_100
        m = _evaluate_predictions(split.y_score_test, split.y_rel_test, blended, split.groups_test)
        m["reg_weight"] = round(alpha, 2)
        m["rank_weight"] = round(1.0 - alpha, 2)
        blend_sweep.append(m)

    chosen_blend = next(r for r in blend_sweep if abs(r["reg_weight"] - 0.70) < 1e-6)
    reg_only = next(r for r in blend_sweep if abs(r["reg_weight"] - 1.0) < 1e-6)
    rank_only = next(r for r in blend_sweep if abs(r["reg_weight"] - 0.0) < 1e-6)

    # Normalized feature importances (%)
    reg_imp = np.asarray(regressor.booster_.feature_importance(importance_type="gain"), dtype=np.float64)
    rank_imp = np.asarray(ranker.booster_.feature_importance(importance_type="gain"), dtype=np.float64)
    reg_pct = (reg_imp / max(reg_imp.sum(), 1e-9)) * 100.0
    rank_pct = (rank_imp / max(rank_imp.sum(), 1e-9)) * 100.0
    combined_pct = 0.70 * reg_pct + 0.30 * rank_pct

    feature_importances = sorted(
        [
            {
                "feature": name,
                "regressor_gain_pct": round(float(rp), 2),
                "lambdarank_gain_pct": round(float(kp), 2),
                "blended_gain_pct": round(float(cp), 2),
            }
            for name, rp, kp, cp in zip(FEATURE_NAMES, reg_pct, rank_pct, combined_pct)
        ],
        key=lambda x: -x["blended_gain_pct"],
    )

    thresh_bench = build_skill_threshold_benchmark(emb)

    eval_report: Dict[str, Any] = {
        "dataset": {
            "num_jds_total": num_jds,
            "candidates_per_jd": candidates_per_jd,
            "train_jds": len(split.groups_train),
            "test_jds": len(split.groups_test),
            "train_pairs": int(split.X_train.shape[0]),
            "test_pairs": int(split.X_test.shape[0]),
            "feature_dim": len(FEATURE_NAMES),
        },
        "thresholds": {
            "semantic_skill_threshold": SEMANTIC_SKILL_THRESHOLD,
            "blend_regression_weight": 0.70,
            "blend_lambdarank_weight": 0.30,
            "rank_calibrator_slope": round(slope, 4),
            "rank_calibrator_intercept": round(intercept, 4),
        },
        "threshold_benchmark": thresh_bench,
        "comparison": {
            "exact_skill_baseline": exact_metrics,
            "lambdarank_only": rank_only,
            "regression_only": reg_only,
            "hybrid_70_30": chosen_blend,
        },
        "blend_weight_sweep": blend_sweep,
        "feature_importances": feature_importances,
    }

    artifact = {
        "regressor": regressor,
        "ranker": ranker,
        "feature_names": FEATURE_NAMES,
        "reg_weight": 0.70,
        "rank_weight": 0.30,
        "semantic_threshold": SEMANTIC_SKILL_THRESHOLD,
        "rank_calibrator": {"slope": slope, "intercept": intercept},
        "eval_report": eval_report,
    }

    out_p = Path(output_path)
    out_p.parent.mkdir(parents=True, exist_ok=True)
    with out_p.open("wb") as f:
        pickle.dump(artifact, f)

    rep_p = Path(eval_report_path)
    rep_p.parent.mkdir(parents=True, exist_ok=True)
    rep_p.write_text(json.dumps(eval_report, indent=2), encoding="utf-8")

    return eval_report
