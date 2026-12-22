"""Step 19: 70% Regression + 30% LambdaRank Candidate Ranker & Explanation Engine."""

from __future__ import annotations

import pickle
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

import numpy as np

from src.matching.embedder import SEMANTIC_SKILL_THRESHOLD, SemanticEmbedder
from src.matching.features import MatchEvidence, _coerce_candidate, extract_pair_features
from src.ranking.trainer import DEFAULT_RANKER_PATH, apply_rank_calibration


@dataclass
class RankedCandidate:
    """Single ranked candidate record with full skill/requirement references and explanation."""

    rank: int
    candidate_id: str
    name: str
    source_file: str
    final_score: float
    regression_score: float
    lambdarank_score: float
    lambdarank_raw: float
    matched_required_skills: List[Dict[str, Any]] = field(default_factory=list)
    missing_required_skills: List[str] = field(default_factory=list)
    matched_preferred_skills: List[Dict[str, Any]] = field(default_factory=list)
    missing_preferred_skills: List[str] = field(default_factory=list)
    experience_ref: Dict[str, Any] = field(default_factory=dict)
    education_ref: Dict[str, Any] = field(default_factory=dict)
    designation_ref: Dict[str, Any] = field(default_factory=dict)
    certification_ref: Dict[str, Any] = field(default_factory=dict)
    location_ref: Dict[str, Any] = field(default_factory=dict)
    features: Dict[str, float] = field(default_factory=dict)
    explanation: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def _build_explanation(
    final_score: float,
    reg_score: float,
    rank_score: float,
    evidence: MatchEvidence,
) -> str:
    req_m = evidence.matched_required_skills
    req_miss = evidence.missing_required_skills
    total_req = len(req_m) + len(req_miss)
    exact_cnt = sum(1 for x in req_m if x.get("method") == "exact")
    sem_items = [x for x in req_m if x.get("method") == "semantic"]

    parts: List[str] = [
        f"Score {final_score:.2f}/100 (70% Reg={reg_score:.2f} + 30% LambdaRank={rank_score:.2f})."
    ]
    if total_req > 0:
        sem_note = ""
        if sem_items:
            bridges = ", ".join(
                f"{s['jd_skill']}~{s['resume_skill']} ({s['similarity']:.2f})" for s in sem_items[:3]
            )
            sem_note = f", incl. {len(sem_items)} semantic [{bridges}]"
        parts.append(f"Required skills: {len(req_m)}/{total_req} matched ({exact_cnt} exact{sem_note}).")
    if req_miss:
        parts.append(f"Missing required: {', '.join(req_miss)}.")
    else:
        parts.append("Missing required: None.")

    pref_m = evidence.matched_preferred_skills
    total_pref = len(pref_m) + len(evidence.missing_preferred_skills)
    if total_pref > 0:
        parts.append(f"Preferred skills: {len(pref_m)}/{total_pref} matched.")

    exp_r = evidence.experience_ref
    req_y = exp_r.get("required_min_years")
    cand_y = exp_r.get("candidate_years")
    if req_y is not None:
        cand_disp = f"{cand_y} yrs" if cand_y is not None else "not specified"
        parts.append(f"Experience: {cand_disp} vs {req_y}+ yrs required ({exp_r.get('status')}).")

    edu_r = evidence.education_ref
    if edu_r.get("required_level", 0) > 0:
        parts.append(
            f"Education: {edu_r.get('candidate_level_label')} vs {edu_r.get('required_level_label')} ({edu_r.get('status')})."
        )

    return " ".join(parts)


class CandidateRanker:
    """Loads candidate_ranker.pkl and produces ranked Top-N candidates with evidence."""

    def __init__(
        self,
        artifact: Dict[str, Any],
        embedder: Optional[SemanticEmbedder] = None,
    ):
        self.regressor = artifact["regressor"]
        self.ranker = artifact["ranker"]
        self.feature_names: List[str] = list(artifact["feature_names"])
        self.reg_weight: float = float(artifact.get("reg_weight", 0.70))
        self.rank_weight: float = float(artifact.get("rank_weight", 0.30))
        self.semantic_threshold: float = float(artifact.get("semantic_threshold", SEMANTIC_SKILL_THRESHOLD))
        cal = artifact.get("rank_calibrator") or {"slope": 1.0, "intercept": 0.0}
        self.cal_slope: float = float(cal["slope"])
        self.cal_intercept: float = float(cal["intercept"])
        self.eval_report: Dict[str, Any] = dict(artifact.get("eval_report") or {})
        self.embedder = embedder or SemanticEmbedder()

    @classmethod
    def load(
        cls,
        model_path: str | Path = DEFAULT_RANKER_PATH,
        embedder: Optional[SemanticEmbedder] = None,
    ) -> "CandidateRanker":
        p = Path(model_path)
        if not p.exists():
            raise FileNotFoundError(f"Ranker pickle not found at: {p}")
        with p.open("rb") as f:
            artifact = pickle.load(f)
        return cls(artifact=artifact, embedder=embedder)

    def rank_candidates(
        self,
        jd: Any,
        candidates: Sequence[Any],
        top_k: Optional[int] = 10,
        reg_weight: Optional[float] = None,
        rank_weight: Optional[float] = None,
    ) -> List[RankedCandidate]:
        if not candidates:
            return []

        w_reg = self.reg_weight if reg_weight is None else float(reg_weight)
        w_rank = self.rank_weight if rank_weight is None else float(rank_weight)
        w_sum = w_reg + w_rank
        if w_sum > 0:
            w_reg /= w_sum
            w_rank /= w_sum

        vecs: List[np.ndarray] = []
        evidences: List[MatchEvidence] = []
        meta: List[Dict[str, Any]] = []
        for cand in candidates:
            cdict = _coerce_candidate(cand)
            vec, ev = extract_pair_features(
                jd,
                cand,
                embedder=self.embedder,
                semantic_threshold=self.semantic_threshold,
            )
            vecs.append(vec)
            evidences.append(ev)
            meta.append(cdict)

        X = np.vstack(vecs).astype(np.float32)
        reg_scores = np.clip(self.regressor.predict(X), 0.0, 100.0)
        rank_raw = self.ranker.predict(X)
        rank_scores = apply_rank_calibration(rank_raw, self.cal_slope, self.cal_intercept)
        final_scores = np.clip(w_reg * reg_scores + w_rank * rank_scores, 0.0, 100.0)

        order = np.argsort(-final_scores)
        if top_k is not None and top_k > 0:
            order = order[:top_k]

        results: List[RankedCandidate] = []
        for rank_idx, idx in enumerate(order, start=1):
            ev = evidences[int(idx)]
            m = meta[int(idx)]
            f_score = round(float(final_scores[int(idx)]), 2)
            r_score = round(float(reg_scores[int(idx)]), 2)
            k_score = round(float(rank_scores[int(idx)]), 2)
            k_raw = round(float(rank_raw[int(idx)]), 4)

            results.append(
                RankedCandidate(
                    rank=rank_idx,
                    candidate_id=str(m["candidate_id"]),
                    name=str(m["name"] or "Unknown Candidate"),
                    source_file=str(m["source_file"]),
                    final_score=f_score,
                    regression_score=r_score,
                    lambdarank_score=k_score,
                    lambdarank_raw=k_raw,
                    matched_required_skills=ev.matched_required_skills,
                    missing_required_skills=ev.missing_required_skills,
                    matched_preferred_skills=ev.matched_preferred_skills,
                    missing_preferred_skills=ev.missing_preferred_skills,
                    experience_ref=ev.experience_ref,
                    education_ref=ev.education_ref,
                    designation_ref=ev.designation_ref,
                    certification_ref=ev.certification_ref,
                    location_ref=ev.location_ref,
                    features=ev.feature_dict,
                    explanation=_build_explanation(f_score, r_score, k_score, ev),
                )
            )
        return results


def rank_candidates(
    jd: Any,
    candidates: Sequence[Any],
    model_path: str | Path = DEFAULT_RANKER_PATH,
    top_k: Optional[int] = 10,
    embedder: Optional[SemanticEmbedder] = None,
) -> List[RankedCandidate]:
    """Convenience wrapper loading candidate_ranker.pkl and returning ranked Top-N candidates."""
    engine = CandidateRanker.load(model_path=model_path, embedder=embedder)
    return engine.rank_candidates(jd=jd, candidates=candidates, top_k=top_k)
