"""Chunked GLiNER + Regex Resume NER extractor (disentangled prompts for rich profile building)."""

from __future__ import annotations

from typing import Dict, List, Sequence, Tuple

from src.ner.regex_extractors import extract_contact_and_meta


# Fine-grained descriptive prompts so projects, clubs, majors, tools & spoken languages stay cleanly separated
GLINER_ENTITY_PROMPTS: List[str] = [
    "person name",
    "employer or company",
    "student club, society, or organization",
    "job title or professional designation",
    "technical skill or domain",
    "programming language",
    "software framework, library, or developer tool",
    "database or cloud technology",
    "academic degree or qualification",
    "academic major or specialization",
    "university or school institution",
    "city, state, or country",
    "certification or credential",
    "spoken human language",
    "project name",
    "achievement or award",
    "work experience duration",
]

PROMPT_TO_CANONICAL: Dict[str, str] = {
    "person name": "PERSON",
    "employer or company": "COMPANY",
    "student club, society, or organization": "ORGANIZATION",
    "job title or professional designation": "DESIGNATION",
    "technical skill or domain": "SKILL_TECH",
    "programming language": "SKILL_LANG",
    "software framework, library, or developer tool": "SKILL_TOOL",
    "database or cloud technology": "SKILL_DB",
    "academic degree or qualification": "DEGREE",
    "academic major or specialization": "SPECIALIZATION",
    "university or school institution": "COLLEGE",
    "city, state, or country": "LOCATION",
    "certification or credential": "CERTIFICATION",
    "spoken human language": "LANGUAGE",
    "project name": "PROJECT",
    "achievement or award": "ACHIEVEMENT",
    "work experience duration": "EXPERIENCE",
}

CANONICAL_TO_KAGGLE: Dict[str, str] = {
    "PERSON": "PERSON",
    "COMPANY": "COMPANY",
    "ORGANIZATION": "COMPANY",
    "DESIGNATION": "DESIGNATION",
    "SKILL_TECH": "SKILL",
    "SKILL_LANG": "SKILL",
    "SKILL_TOOL": "SKILL",
    "SKILL_DB": "SKILL",
    "SKILL": "SKILL",
    "DEGREE": "EDUCATION",
    "SPECIALIZATION": "EDUCATION",
    "COLLEGE": "EDUCATION",
    "LOCATION": "LOCATION",
    "CERTIFICATION": "CERTIFICATION",
    "LANGUAGE": "LANGUAGE",
    "EXPERIENCE": "EXPERIENCE",
    "PROJECT": "OTHER",
    "ACHIEVEMENT": "OTHER",
}


def _chunk_text_by_chars(
    text: str,
    max_chars: int = 1200,
    overlap_chars: int = 220,
) -> List[Tuple[int, str]]:
    n = len(text)
    if n <= max_chars:
        return [(0, text)]

    chunks: List[Tuple[int, str]] = []
    start = 0
    while start < n:
        target_end = min(n, start + max_chars)
        if target_end < n:
            nl = text.rfind("\n", start + max_chars // 2, target_end)
            sp = text.rfind(" ", start + max_chars // 2, target_end)
            cut = nl if nl != -1 else (sp if sp != -1 else target_end)
            end = max(start + 1, cut)
        else:
            end = n
        chunks.append((start, text[start:end]))
        if end >= n:
            break
        next_start = max(start + 1, end - overlap_chars)
        ws = text.find(" ", next_start, end)
        if ws != -1:
            next_start = ws + 1
        start = next_start
    return chunks


class GlinerResumeNER:
    """Chunked GLiNER + Regex resume extractor (no hardcoded entity dictionaries or layouts)."""

    def __init__(
        self,
        model_name: str = "urchade/gliner_small-v2.1",
        threshold: float = 0.28,
        device: str | None = None,
    ):
        from gliner import GLiNER
        import torch

        self.model_name = model_name
        self.threshold = threshold
        self.device = device or ("cuda" if torch.cuda.is_available() else "cpu")
        try:
            self.model = GLiNER.from_pretrained(model_name, local_files_only=True)
        except Exception:
            self.model = GLiNER.from_pretrained(model_name)
        if hasattr(self.model, "to"):
            self.model = self.model.to(self.device)

    def predict_entities(
        self,
        text: str,
        labels: Sequence[str] = GLINER_ENTITY_PROMPTS,
        threshold: float | None = None,
        map_to_kaggle: bool = False,
    ) -> List[Dict[str, object]]:
        thr = self.threshold if threshold is None else threshold
        chunks = _chunk_text_by_chars(text, max_chars=1200, overlap_chars=220)

        raw_spans: List[Dict[str, object]] = []
        for offset, chunk_str in chunks:
            if not chunk_str.strip():
                continue
            preds = self.model.predict_entities(chunk_str, list(labels), threshold=thr)
            for p in preds:
                g_start = offset + int(p["start"])
                g_end = offset + int(p["end"])
                span_txt = text[g_start:g_end].strip(" ,;:|•●▪\n\t")
                if not span_txt:
                    continue
                canonical = PROMPT_TO_CANONICAL.get(p["label"], p["label"].upper())
                if map_to_kaggle:
                    canonical = CANONICAL_TO_KAGGLE.get(canonical, canonical)
                raw_spans.append(
                    {
                        "text": span_txt,
                        "label": canonical,
                        "start": g_start,
                        "end": g_end,
                        "score": round(float(p["score"]), 4),
                    }
                )

        # Deduplicate overlapping spans keeping highest-score span
        raw_spans.sort(key=lambda x: (-float(x["score"]), int(x["start"]), -(int(x["end"]) - int(x["start"]))))
        accepted: List[Dict[str, object]] = []
        for sp in raw_spans:
            s1, e1 = int(sp["start"]), int(sp["end"])
            overlap = any(
                not (e1 <= int(a["start"]) or s1 >= int(a["end"]))
                for a in accepted
            )
            if not overlap:
                accepted.append(sp)

        accepted.sort(key=lambda x: int(x["start"]))
        return accepted

    def predict_with_regex(self, text: str, threshold: float | None = None) -> Dict[str, object]:
        entities = self.predict_entities(text, threshold=threshold, map_to_kaggle=False)
        regex_meta = extract_contact_and_meta(text)
        return {
            "entities": entities,
            "regex_meta": regex_meta,
        }
