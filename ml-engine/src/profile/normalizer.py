"""Generic & semantic normalization for skills, degrees, designations, and locations."""

from __future__ import annotations

import re
from functools import lru_cache
from typing import Dict, Iterable, List, Optional, Tuple


_PUNCT_RE = re.compile(r"[^\w\s+#./-]")
_SPACE_RE = re.compile(r"\s+")

_DEGREE_LEVEL_PATTERNS = [
    (4, re.compile(r"\b(ph\.?d|doctorate|d\.?phil)\b", re.IGNORECASE)),
    (3, re.compile(r"\b(m\.?tech|m\.?e\.?|m\.?s\.?|m\.?sc|mba|mca|m\.?com|m\.?a\.?|master'?s?|post\s*graduate|pg[\s\-]?dip)\b", re.IGNORECASE)),
    (2, re.compile(r"\b(b\.?tech|b\.?e\.?|b\.?sc|bca|b\.?com|b\.?a\.?|bachelor'?s?|undergraduate|b\.?des)\b", re.IGNORECASE)),
    (1, re.compile(r"\b(diploma|associate|polytechnic|high\s*school|12th|class\s*xii|class\s*x|10th|hsc|ssc)\b", re.IGNORECASE)),
]

_DEGREE_CANONICAL_MAP: Dict[str, str] = {
    "b.tech": "Bachelor of Technology",
    "btech": "Bachelor of Technology",
    "bachelor of technology": "Bachelor of Technology",
    "b.e": "Bachelor of Engineering",
    "b.e.": "Bachelor of Engineering",
    "bachelor of engineering": "Bachelor of Engineering",
    "m.tech": "Master of Technology",
    "mtech": "Master of Technology",
    "master of technology": "Master of Technology",
    "m.e": "Master of Engineering",
    "m.e.": "Master of Engineering",
    "master of engineering": "Master of Engineering",
    "bca": "Bachelor of Computer Applications",
    "mca": "Master of Computer Applications",
    "b.sc": "Bachelor of Science",
    "bsc": "Bachelor of Science",
    "bachelor of science": "Bachelor of Science",
    "m.sc": "Master of Science",
    "msc": "Master of Science",
    "master of science": "Master of Science",
    "bba": "Bachelor of Business Administration",
    "mba": "Master of Business Administration",
    "ph.d": "Doctor of Philosophy",
    "phd": "Doctor of Philosophy",
    "class xii": "Class XII",
    "class x": "Class X",
}

_SKILL_ALIASES: Dict[str, str] = {
    "py": "Python",
    "python3": "Python",
    "python programming": "Python",
    "js": "JavaScript",
    "ecmascript": "JavaScript",
    "java script": "JavaScript",
    "ts": "TypeScript",
    "ml": "Machine Learning",
    "machine learning": "Machine Learning",
    "dl": "Deep Learning",
    "deep learning": "Deep Learning",
    "ai": "AI",
    "artificial intelligence": "Artificial Intelligence",
    "ai/ml": "AI/ML",
    "nlp": "Natural Language Processing",
    "natural language processing": "Natural Language Processing",
    "cv": "Computer Vision",
    "computer vision": "Computer Vision",
    "tensorflow": "TensorFlow",
    "tf": "TensorFlow",
    "pytorch": "PyTorch",
    "k8s": "Kubernetes",
    "sklearn": "Scikit-learn",
    "scikit learn": "Scikit-learn",
    "scikit-learn": "Scikit-learn",
    "reactjs": "React",
    "react.js": "React",
    "nodejs": "Node.js",
    "node js": "Node.js",
    "postgres": "PostgreSQL",
    "postgresql db": "PostgreSQL",
    "rest api": "REST APIs",
    "restful apis": "REST APIs",
    "rest apis": "REST APIs",
    "ci cd": "CI/CD",
    "powerbi": "Power BI",
    "ms excel": "Excel",
    "microsoft excel": "Excel",
    "opencv": "OpenCV",
    "mediapipe": "MediaPipe",
    "pycharm": "PyCharm",
    "jupyter": "Jupyter Notebook",
    "jupyter notebook": "Jupyter Notebook",
    "rag": "RAG",
}

# Category hints for clean structured skill grouping
_PROG_LANG_SET = {
    "python", "c++", "c", "c#", "java", "javascript", "typescript", "sql",
    "go", "rust", "r", "php", "ruby", "swift", "kotlin", "scala", "matlab", "bash",
}
_DB_CLOUD_SET = {
    "postgresql", "mysql", "mongodb", "redis", "sqlite", "oracle", "sql server",
    "qdrant", "pinecone", "milvus", "faiss", "chromadb", "elasticsearch",
    "aws", "azure", "gcp", "google cloud platform", "docker", "kubernetes",
    "terraform", "firebase", "snowflake", "airflow",
}
_FRAMEWORK_TOOL_SET = {
    "tensorflow", "keras", "pytorch", "scikit-learn", "xgboost", "lightgbm", "catboost",
    "opencv", "mediapipe", "fastapi", "flask", "django", "react", "angular", "vue.js",
    "node.js", "express", "spring", "spring boot", "hibernate", "pandas", "numpy",
    "librosa", "ffmpeg", "hugging face", "transformers", "langchain", "git", "github",
    "vs code", "pycharm", "jupyter notebook", "tableau", "power bi", "selenium", "jira",
    "cnn", "mobilenetv2", "whisper", "easyocr", "clip", "rag", "rest apis",
}

_DESIGNATION_ALIASES: Dict[str, str] = {
    "swe": "Software Engineer",
    "sde": "Software Development Engineer",
    "ml engineer": "Machine Learning Engineer",
    "sr. software engineer": "Senior Software Engineer",
    "sr software engineer": "Senior Software Engineer",
    "jr. software engineer": "Junior Software Engineer",
    "jr software engineer": "Junior Software Engineer",
}

_CITY_INFO: Dict[str, Tuple[str, Optional[str], Optional[str]]] = {
    "bangalore": ("Bengaluru", "Karnataka", "India"),
    "bengaluru": ("Bengaluru", "Karnataka", "India"),
    "bombay": ("Mumbai", "Maharashtra", "India"),
    "mumbai": ("Mumbai", "Maharashtra", "India"),
    "madras": ("Chennai", "Tamil Nadu", "India"),
    "chennai": ("Chennai", "Tamil Nadu", "India"),
    "calcutta": ("Kolkata", "West Bengal", "India"),
    "kolkata": ("Kolkata", "West Bengal", "India"),
    "gurgaon": ("Gurugram", "Haryana", "India"),
    "gurugram": ("Gurugram", "Haryana", "India"),
    "allahabad": ("Prayagraj", "Uttar Pradesh", "India"),
    "prayagraj": ("Prayagraj", "Uttar Pradesh", "India"),
    "hyderabad": ("Hyderabad", "Telangana", "India"),
    "pune": ("Pune", "Maharashtra", "India"),
    "delhi": ("Delhi", "Delhi", "India"),
    "new delhi": ("New Delhi", "Delhi", "India"),
    "noida": ("Noida", "Uttar Pradesh", "India"),
    "gwalior": ("Gwalior", "Madhya Pradesh", "India"),
    "indore": ("Indore", "Madhya Pradesh", "India"),
    "bhopal": ("Bhopal", "Madhya Pradesh", "India"),
    "kaushambi": ("Kaushambi", "Uttar Pradesh", "India"),
    "lucknow": ("Lucknow", "Uttar Pradesh", "India"),
    "jaipur": ("Jaipur", "Rajasthan", "India"),
}

_SECTION_NOISE_RE = re.compile(
    r"^(?:technical\s+skills(?:\s*&\s*interests)?|skills|core\s+competencies|"
    r"education|experience|personal\s+projects|achievements|cgpa|gpa|percentage|"
    r"resume|languages|domains|libraries|tools|area\s+of\s+interest|"
    r"positions\s+of\s+responsibility|1st\s+position|member|team\s+member)$",
    re.IGNORECASE,
)

_NON_COLLEGE_PLATFORMS = {
    "linkedin", "github", "gitlab", "leetcode", "hackerrank",
    "codechef", "codeforces", "kaggle", "coursera", "udemy", "indeed",
}

_SPOKEN_LANGUAGES = {
    "english", "hindi", "spanish", "french", "german", "mandarin", "chinese",
    "japanese", "korean", "arabic", "bengali", "tamil", "telugu", "marathi",
    "gujarati", "punjabi", "urdu", "portuguese", "russian", "italian",
}


def normalize_token_text(value: str) -> str:
    if not value:
        return ""
    s = value.strip().lower()
    s = _PUNCT_RE.sub(" ", s)
    s = _SPACE_RE.sub(" ", s).strip(" .,-/")
    return s


def canonical_compact_key(value: str) -> str:
    norm = normalize_token_text(value)
    return re.sub(r"[\s.\-_]+", "", norm)


def normalize_skill(skill: str) -> str:
    cleaned = _SPACE_RE.sub(" ", str(skill)).strip(" ,;:|•●▪\t\n")
    low = normalize_token_text(cleaned)
    return _SKILL_ALIASES.get(low, cleaned)


def normalize_skill_with_meta(skill: str) -> Dict[str, object]:
    """Normalize a skill and return traceability metadata (canonical_mapping / semantic_embedding / retained)."""
    cleaned = _SPACE_RE.sub(" ", str(skill)).strip(" ,;:|•●▪\t\n")
    low = normalize_token_text(cleaned)
    if low in _SKILL_ALIASES:
        return {
            "original": cleaned,
            "normalized": _SKILL_ALIASES[low],
            "method": "canonical_mapping",
            "confidence": 1.0,
        }
    return {
        "original": cleaned,
        "normalized": cleaned,
        "method": "semantic_embedding" if len(cleaned.split()) <= 3 else "retained",
        "confidence": 1.0 if len(cleaned.split()) <= 3 else 0.75,
    }


def classify_skill_bucket(norm_skill: str, source_label: str = "SKILL") -> str:
    low = norm_skill.strip().lower()
    if low in _PROG_LANG_SET or source_label == "SKILL_LANG":
        if low in _FRAMEWORK_TOOL_SET:
            return "frameworks_and_tools"
        if low in _DB_CLOUD_SET:
            return "databases_and_cloud"
        return "programming_languages"
    if low in _DB_CLOUD_SET or source_label == "SKILL_DB":
        return "databases_and_cloud"
    if low in _FRAMEWORK_TOOL_SET or source_label == "SKILL_TOOL":
        return "frameworks_and_tools"
    return "technical"


def normalize_degree(degree: str) -> str:
    cleaned = _SPACE_RE.sub(" ", str(degree)).strip(" ,;:|•●▪\t\n")
    return _DEGREE_CANONICAL_MAP.get(cleaned.lower(), cleaned)


def normalize_designation(title: str) -> str:
    cleaned = _SPACE_RE.sub(" ", str(title)).strip(" ,;:|•●▪\t\n")
    return _DESIGNATION_ALIASES.get(cleaned.lower(), cleaned)


def normalize_location(loc: str) -> str:
    cleaned = _SPACE_RE.sub(" ", str(loc)).strip(" ,;:|•●▪\t\n")
    info = _CITY_INFO.get(cleaned.lower())
    return info[0] if info else cleaned


def normalize_location_entry(loc: str) -> Dict[str, Optional[str]]:
    cleaned = _SPACE_RE.sub(" ", str(loc)).strip(" ,;:|•●▪\t\n")
    info = _CITY_INFO.get(cleaned.lower())
    if info:
        return {"original": cleaned, "city": info[0], "state": info[1], "country": info[2]}
    return {"original": cleaned, "city": cleaned, "state": None, "country": None}


def is_noise_skill(value: str) -> bool:
    v = value.strip()
    if not v or len(v) > 55 or len(v.split()) > 5:
        return True
    if _SECTION_NOISE_RE.match(v):
        return True
    return False


def is_non_college_platform(value: str) -> bool:
    return value.strip().lower() in _NON_COLLEGE_PLATFORMS


def split_spoken_languages(raw_val: str) -> List[str]:
    parts = re.split(r"[,/|&+\n]+", raw_val)
    out = []
    for p in parts:
        w = p.strip(" .:-–—\t")
        if w and w.lower() in _SPOKEN_LANGUAGES:
            out.append(w.title())
    return out


def deduplicate_preserving_order(items: Iterable[str]) -> List[str]:
    seen = set()
    out: List[str] = []
    for item in items:
        cleaned = _SPACE_RE.sub(" ", str(item)).strip(" ,;:|•●▪\t\n")
        if not cleaned:
            continue
        key = canonical_compact_key(cleaned)
        if not key or key in seen:
            continue
        seen.add(key)
        out.append(cleaned)
    return out


def infer_degree_level(education_entries: Iterable[str], prefer_minimum_on_or: bool = False) -> int:
    levels: List[int] = []
    for entry in education_entries:
        matched_in_entry: List[int] = []
        for level, pat in _DEGREE_LEVEL_PATTERNS:
            if pat.search(entry):
                matched_in_entry.append(level)
        if matched_in_entry:
            if prefer_minimum_on_or and re.search(r"\bor\b", entry, re.IGNORECASE):
                levels.append(min(matched_in_entry))
            else:
                levels.append(max(matched_in_entry))
    return max(levels) if levels else 0


def degree_level_name(level: int) -> str:
    return {
        0: "Unspecified",
        1: "Diploma / Associate",
        2: "Bachelor's",
        3: "Master's",
        4: "Doctorate / PhD",
    }.get(level, "Unspecified")


def split_compound_skill_span(span_text: str) -> List[str]:
    parts = re.split(r"[,|;/•●▪\n]+", span_text)
    cleaned: List[str] = []
    for p in parts:
        p = p.strip(" .:-–—\t")
        if p and len(p) <= 60 and len(p.split()) <= 5:
            cleaned.append(p)
    return cleaned if cleaned else ([span_text.strip()] if span_text.strip() else [])


def is_remote_location(loc: Optional[str]) -> bool:
    if not loc:
        return False
    return bool(re.search(r"\b(remote|anywhere|work\s+from\s+home|wfh|hybrid)\b", loc, re.IGNORECASE))
