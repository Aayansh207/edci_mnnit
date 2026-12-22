# 🎯 Resume Matching & Candidate Ranking Engine

A **100% local, explainable, end-to-end Resume Screening, Semantic Matching, and Learning-to-Rank Engine** built for college placement and recruitment platforms. Upload arbitrary resumes (`.pdf`, `.docx`, `.txt`, `.json`) alongside any Job Description (`.txt`, `.pdf`, `.docx`), and automatically score, rank, and shortlist the **Top-N candidates** (`Top 10` / `Top 20`) with full requirement-level audit evidence — **zero external LLM APIs and zero hardcoded resume templates.**

> **Example Input:** `data/jds/sample_jd_web.txt` (*Frontend Web Designer & Developer, 3+ yrs, Bachelor's*) vs `5` sample applicant PDF resumes in `data/raw/resumes/`  
> **Output:** Ranked shortlist (`#1 John Huber — 60.43/100`, `#2 Michelle Lopez — 12.17/100`, ...) with exact vs. semantic skill matches (`HTML ~ HTML5 @ 0.7721`), missing skills (`TypeScript, front-end development, cross-browser compatibility`), experience/education checks, and human-readable explanations.

---

## 📑 Table of Contents

- [🌟 Key Features](#-key-features)
- [🏗️ System Architecture](#️-system-architecture)
- [🔄 How It Works](#-how-it-works)
  - [1. Resume Ingestion, Hybrid NER & Normalization](#1-resume-ingestion-hybrid-ner--normalization)
  - [2. Zero-Shot JD Parsing (GLiNER 2.5)](#2-zero-shot-jd-parsing-gliner-25)
  - [3. Semantic Matching & 15-D Feature Engineering](#3-semantic-matching--15-d-feature-engineering)
  - [4. Dual Learning-to-Rank & 70/30 Scoring](#4-dual-learning-to-rank--7030-scoring)
- [💻 Tech Stack](#-tech-stack)
- [📂 Project Directory Structure](#-project-directory-structure)
- [🚀 Getting Started](#-getting-started)
  - [Prerequisites](#prerequisites)
  - [Installation](#installation)
  - [Model Weights & Training Setup](#model-weights--training-setup)
- [📡 CLI & Output Reference](#-cli--output-reference)
- [📊 Calibration, Benchmarks & Technical Report](#-calibration-benchmarks--technical-report)
- [🧪 Testing & Stage Inspection](#-testing--stage-inspection)
- [🗺️ Roadmap](#️-roadmap)

---

## 🌟 Key Features

- **100% Local & Private Inference:** Runs completely offline/on-premise using PyTorch, Hugging Face Transformers, and LightGBM — zero OpenAI/Gemini/Claude API costs or data leaks.
- **Layout-Agnostic Multi-Format Ingestion:** Extracts reading-order text across single-column, multi-column, one-page, and multi-page `.pdf` (via PyMuPDF `sort=True`), `.docx`, `.txt`, `.md`, and `.json` files without template assumptions.
- **3-Model Hybrid Resume NER:** Fuses **GLiNER (`urchade/gliner_small-v2.1`)** (17 disentangled entity prompts), **Fine-Tuned `BERT` (`dslim/bert-base-NER`)** trained with `word_ids()` subword alignment on Kaggle resumes, and **Deterministic Regex** (`email`, `phone`, `links`, `YoE`).
- **Rich Profile Normalization:** Maps skill aliases (`React.js → React`, `ML → Machine Learning`, `k8s → Kubernetes`), categorizes skills (`technical`, `programming_languages`, `frameworks_and_tools`, `databases_and_cloud`, `spoken_languages`), enriches Indian locations, infers ordinal degree levels (`1..4`), and filters URL/club noise.
- **Zero-Shot JD Parsing with Context Disambiguation:** Powered by **GLiNER 2.5 (`fastino/gliner2.5-base-v1`)** to separate mandatory `required` vs. `preferred` skills, experience ranges, minimum education levels, certifications, work mode, and salary.
- **Calibrated Dense Semantic Matching:** Uses local **Sentence-BERT (`sentence-transformers/all-MiniLM-L6-v2`)** (`384-d`) calibrated on a 49-pair benchmark (`tau_sem = 0.42`, `Precision = 1.000`, `0/29` hard-negative false positives) plus certification boilerplate stripping.
- **Dual Learning-to-Rank Engine:** Combines **`LGBMRegressor`** (calibrated `0–100` scoring) and **`LGBMRanker` (`LambdaRank`)** (listwise Top-K ordering) via a validated **70% Regression + 30% LambdaRank** blend (`NDCG@10 = 0.9986`, `Spearman rho = 0.9882`).
- **Audit-Ready Explanations & Vector PDF Report:** Every ranked candidate includes `matched_required_skills`, `missing_required_skills`, experience/education/location references, all 15 feature values, and an optional local 8-page calibration & benchmark PDF (`reports/matching_ranking_report.pdf`, generated via `generate-report`).

---

## 🏗️ System Architecture

```text
┌───────────────────────────────────────────┐     ┌───────────────────────────────────────────┐
│      Applicant Resumes (PDF/DOCX/TXT)     │     │     Job Description (TXT / PDF / DOCX)    │
└─────────────────────┬─────────────────────┘     └─────────────────────┬─────────────────────┘
                      ▼                                                 ▼
      PyMuPDF (sort=True) / python-docx                  Step 16: GLiNER 2.5 JD Processor
      [src/profile/pdf_extractor.py]                     [fastino/gliner2.5-base-v1]
                      │                                  • Required vs. Preferred skills
                      ▼                                  • Min/Max YoE & Seniority
      3-Model Hybrid Resume NER [src/ner/]               • Ordinal Degree Level (1..4)
      • GLiNER small-v2.1 (17 entity prompts)                           │
      • Fine-Tuned BERT v2 (14 labels, 29 BIO)                          ▼
      • Regex (Email / Phone / Links / YoE)              Structured JobDescriptionProfile
                      │                                  [src/jd/models.py, parser.py]
                      ▼                                                 │
      Canonical Normalization & Structuring                             │
      [src/profile/normalizer.py, extractor.py]                         │
                      │                                                 │
                      ▼                                                 │
         Normalized CandidateProfile                                    │
                      │                                                 │
                      └────────────────────────┬────────────────────────┘
                                               ▼
                     ┌──────────────────────────────────────────────────┐
                     │  Step 17: Pairwise Feature Extraction [15-D]     │
                     │  • Exact canonical + all-MiniLM-L6-v2 (tau=0.42) │
                     │  • Anti-stuffing skill precision focus           │
                     │  • Experience, Education, Role, Certs, Location  │
                     │  • Full MatchEvidence reference dictionary       │
                     └─────────────────────────┬────────────────────────┘
                                               ▼
                     ┌──────────────────────────────────────────────────┐
                     │  Step 18: Dual LightGBM Models                   │
                     │  Saved as models/ranker/candidate_ranker.pkl     │
                     │  ┌─────────────────────┐ ┌─────────────────────┐ │
                     │  │    LGBMRegressor    │ │     LGBMRanker      │ │
                     │  │  (0..100 Fit Score) │ │ (LambdaRank Top-K)  │ │
                     │  └──────────┬──────────┘ └──────────┬──────────┘ │
                     └─────────────┼───────────────────────┼────────────┘
                                   │ 70%                   │ 30% (sigmoid calibrated)
                                   └───────────┬───────────┘
                                               ▼
                     ┌──────────────────────────────────────────────────┐
                     │  Step 19: Final Blended Score & Top-N Output     │
                     │  Rank 1 → Rank N | Score | Matched & Missing     │
                     │  Skills | Requirement References | Explanation   │
                     └──────────────────────────────────────────────────┘
```

---

## 🔄 How It Works

### 1. Resume Ingestion, Hybrid NER & Normalization

```mermaid
flowchart LR
    A["Resume PDF / DOCX / TXT"] --> B["PyMuPDF / python-docx"]
    B --> C["GLiNER small-v2.1 (17 prompts)"]
    B --> D["Fine-Tuned BERT v2 (29 BIO tags)"]
    B --> E["Deterministic Regex"]
    C & D & E --> F["Span Fusion & URL/Club Guards"]
    F --> G["Alias & Category Normalizer"]
    G --> H["Normalized CandidateProfile JSON"]
```

- **Why Hybrid (`GLiNER + BERT v2 + Regex`)?** Zero-shot GLiNER excels at clean span boundaries across arbitrary layouts, while fine-tuned `BERT v2` (`dslim/bert-base-NER` trained on cleaned Kaggle resume spans with strict document-level splits and `word_ids()` subword alignment) recovers domain entities (`PERSON`, `DESIGNATION`, `SKILL`) when GLiNER misses all-caps headers. Regex guarantees exact contact/URL/YoE extraction.
- **Noise & Boundary Guards:** Filters GitHub/LinkedIn URL slugs from leaking into skills, prevents student clubs (`SAE Technical Club`, `Robotics Club`) or project tools from polluting `companies`, and separates spoken languages (`English + Hindi` → `["English", "Hindi"]`).

### 2. Zero-Shot JD Parsing (GLiNER 2.5)

- Runs **`fastino/gliner2.5-base-v1`** (`src/jd/parser.py`) across 12 entity types (`JOB_TITLE`, `COMPANY`, `REQUIRED_SKILL`, `PREFERRED_SKILL`, `SKILL`, `EXPERIENCE`, `EDUCATION`, `CERTIFICATION`, `RESPONSIBILITY`, `LOCATION`, `EMPLOYMENT_TYPE`, `SALARY`).
- Uses nearest section heading (`Requirements` vs. `Preferred / Nice to have`) and sentence cues (`must have` vs. `plus / familiarity with`) to classify skills cleanly into `required` vs. `preferred`, and resolves `"Bachelor's or Master's"` to minimum degree level `2` (`Bachelor's`).

### 3. Semantic Matching & 15-D Feature Engineering

Every `(JD, Candidate)` pair is encoded into a deterministic **15-dimensional feature vector** (`FEATURE_NAMES` in [`src/matching/features.py`](src/matching/features.py)) plus a `MatchEvidence` audit object:

| # | Feature Name | Range | Description & Matching Signal |
|---:|---|---|---|
| 1 | `req_exact_match_ratio` | `[0, 1]` | Fraction of JD required skills matched via exact canonical normalization |
| 2 | `req_hybrid_coverage` | `[0, 1]` | Fraction of JD required skills covered via exact OR semantic cosine >= 0.42 |
| 3 | `req_semantic_mean_sim` | `[0, 1]` | Mean best cosine similarity across all JD required skills |
| 4 | `pref_exact_match_ratio` | `[0, 1]` | Fraction of JD preferred skills matched via exact canonical normalization |
| 5 | `pref_hybrid_coverage` | `[0, 1]` | Fraction of JD preferred skills covered via exact OR semantic cosine >= 0.42 |
| 6 | `skill_precision_focus` | `[0, 1]` | Fraction of candidate skills relevant to JD skills (penalizes keyword stuffing) |
| 7 | `experience_ratio` | `[0, 1.5]` | Capped `candidate_yoe / jd_min_yoe` (`1.0` if JD min is `0`/None; `0.0` if missing) |
| 8 | `meets_min_experience` | `{0, 1}` | Binary flag (`1.0` if `candidate_yoe >= jd_min_yoe`) |
| 9 | `experience_gap_norm` | `[-1, 1]` | Normalized experience delta `clamp((cand_yoe - min_yoe) / max(min_yoe, 1), -1, 1)` |
| 10 | `education_level_ratio` | `[0, 1.25]` | Ordinal ratio `candidate_degree_level / jd_min_degree_level` (`1..4`) |
| 11 | `education_field_sim` | `[0, 1]` | Max cosine similarity between candidate specializations/degrees & JD domain |
| 12 | `designation_title_sim` | `[0, 1]` | Max cosine similarity between JD `job_title` and candidate designations/projects |
| 13 | `profile_jd_semantic_sim` | `[0, 1]` | Document-level cosine between structured candidate summary and JD summary |
| 14 | `certification_match_ratio` | `[0, 1]` | Boilerplate-stripped certification match ratio (`0.5` neutral if JD lists none) |
| 15 | `location_compatibility` | `{0.4, 0.7, 1.0}` | `1.0` Remote or city match; `0.7` Hybrid other city; `0.4` On-site mismatch/unknown |

### 4. Dual Learning-to-Rank & 70/30 Scoring

```mermaid
sequenceDiagram
    autonumber
    participant CLI as CLI / Caller
    participant JD as GLiNER 2.5 JD Parser
    participant NER as Hybrid Resume NER + Normalizer
    participant Feat as 15-D Feature + MiniLM Matcher
    participant Model as candidate_ranker.pkl (Reg + LambdaRank)

    CLI->>JD: Parse Job Description (.txt/.pdf)
    JD-->>CLI: JobDescriptionProfile
    CLI->>NER: Extract all applicant resumes
    NER-->>CLI: List[CandidateProfile]
    CLI->>Feat: Pairwise 15-D features + MatchEvidence
    Feat-->>Model: Feature Matrix X (N x 15)
    Model->>Model: 0.70 * LGBMRegressor + 0.30 * Calibrated LambdaRank
    Model-->>CLI: Ranked Top-N Candidates + Explanations
```

- **Why `70% Regression + 30% LambdaRank`?** `LGBMRegressor` anchors scores to an interpretable `0–100` scale (`RMSE = 1.720`), while `LGBMRanker` (`objective="lambdarank"`, `label_gain=[0, 1, 3, 7, 15]`) optimizes Top-K swaps within each applicant pool. Fitted Platt-style sigmoid calibration (`slope = 0.2144`, `intercept = 0.5751`) maps raw LambdaRank logits monotonically to `[0, 100]` so even `N = 1` scoring works cleanly.

---

## 💻 Tech Stack

- **Deep Learning & NLP:** [PyTorch](https://pytorch.org/) (`CUDA` / `CPU`), [Hugging Face Transformers](https://huggingface.co/docs/transformers) (`dslim/bert-base-NER`), [GLiNER](https://github.com/urchade/GLiNER) (`urchade/gliner_small-v2.1`), [GLiNER 2.5](https://huggingface.co/fastino/gliner2.5-base-v1) (`gliner2`)
- **Semantic Embeddings:** [Sentence-BERT (`sentence-transformers/all-MiniLM-L6-v2`)](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) (`384-d` mean-pooled cosine similarity)
- **Learning-to-Rank & Tabular ML:** [LightGBM](https://lightgbm.readthedocs.io/) (`LGBMRegressor` + `LGBMRanker`), [scikit-learn](https://scikit-learn.org/), [SciPy](https://scipy.org/), [NumPy](https://numpy.org/)
- **Document Parsing & PDF Reporting:** [PyMuPDF (`pymupdf`)](https://pymupdf.readthedocs.io/), [python-docx](https://python-docx.readthedocs.io/), [ReportLab](https://www.reportlab.com/)
- **Testing & Automation:** [pytest](https://docs.pytest.org/), PowerShell test runner

---

## 📂 Project Directory Structure

```text
resume_matching_engine1/
├── data/
│   ├── jds/                                  # Sample Job Descriptions
│   │   ├── sample_jd_ml.txt                  # ML & GenAI Engineer JD
│   │   └── sample_jd_web.txt                 # Frontend Web Designer & Developer JD
│   ├── ranking/                              # Persisted ranking splits (120 JDs, 2,400 pairs)
│   │   ├── dataset_summary.json              # Split metadata, seed & feature schema
│   │   ├── jds.json                          # 120 JDs tagged train / test
│   │   ├── train_pairs.jsonl                 # 1,920 pairs across 96 train JDs
│   │   └── test_pairs.jsonl                  # 480 unseen pairs across 24 held-out test JDs
│   └── raw/
│       ├── resumes/                          # 5 sample PDF test resumes (sample_resume*.pdf)
│       └── train.json                        # (gitignored) Kaggle NER dataset (5,960 resumes)
├── models/
│   ├── bert_resume_ner_v2/                   # Fine-tuned BERT NER config, tokenizer & eval report
│   │   ├── config.json
│   │   ├── eval_report.json                  # Val/Test seqeval & per-entity metrics
│   │   ├── tokenizer.json
│   │   ├── tokenizer_config.json
│   │   └── model.safetensors                 # (gitignored, 411 MB) Trained BERT weights
│   └── ranker/
│       ├── ranker_eval_report.json           # Threshold sweep, blend ablation & gain importances
│       └── candidate_ranker.pkl              # (gitignored) Trained LGBMRegressor + LGBMRanker
├── reports/                                  # (gitignored) Local PDF reports generated via generate-report
├── src/
│   ├── __init__.py
│   ├── api.py                                # Local FastAPI server & interactive test UI
│   ├── cli.py                                # Main CLI (extract, train, rank, report)
│   ├── jd/                                   # Step 16: GLiNER 2.5 JD Parser
│   │   ├── __init__.py
│   │   ├── models.py                         # JobDescriptionProfile dataclass & invariants
│   │   └── parser.py                         # Context-aware GLiNER 2.5 JD extractor
│   ├── matching/                             # Step 17: Semantic Matching & 15-D Features
│   │   ├── __init__.py
│   │   ├── embedder.py                       # all-MiniLM-L6-v2 encoder & 49-pair calibration
│   │   └── features.py                       # 15-D feature builder & MatchEvidence audit
│   ├── ner/                                  # Steps 1-14: NER Data, BIO, BERT & Regex
│   │   ├── __init__.py
│   │   ├── audit_subsets.py                  # Subset imbalance diagnostics
│   │   ├── benchmark_ner.py                  # NER model comparison script
│   │   ├── bert_ner.py                       # BERT token-classification trainer & predictor
│   │   ├── bio_align.py                      # Char-to-BIO & word_ids() subword aligner
│   │   ├── cleaner.py                        # Noisy span & overlap cleaner
│   │   ├── evaluate_ner.py                   # Strict span-level seqeval & confusion tracker
│   │   ├── gliner_ner.py                     # Disentangled 17-prompt GLiNER wrapper
│   │   ├── inspect_dataset.py                # Kaggle JSON dataset explorer
│   │   ├── loader.py                         # Raw JSON record & span loader
│   │   ├── regex_extractors.py               # Email, phone, links & YoE regex
│   │   ├── schema.py                         # 14 entity labels & 29 BIO tags
│   │   ├── splitter.py                       # Stratified 80/10/10 zero-leakage splitter
│   │   └── verify_alignment.py               # Subword label alignment verifier
│   ├── profile/                              # Step 15: Ingestion, Hybrid NER & Normalization
│   │   ├── __init__.py
│   │   ├── extractor.py                      # HybridResumeNER & CandidateProfile builder
│   │   ├── normalizer.py                     # Skill aliases, bucketing, degree & city normalizer
│   │   └── pdf_extractor.py                  # PyMuPDF, python-docx, TXT & JSON reader
│   ├── ranking/                              # Steps 18-19: LambdaRank + Regressor Engine
│   │   ├── __init__.py
│   │   ├── dataset_builder.py                # Multi-domain JD-candidate dataset generator
│   │   ├── ranker.py                         # 70/30 blender & explanation generator
│   │   └── trainer.py                        # LGBMRanker + LGBMRegressor trainer & evaluator
│   └── reports/                              # Vector PDF Report Generator
│       ├── __init__.py
│       └── matching_report_pdf.py            # ReportLab charts, tables & live case studies
├── tests/
│   ├── test_00_basic_pdf_and_real_resume_entities.py
│   ├── test_01_dataset_and_cleaning.py
│   ├── test_02_bio_and_tokenizer_alignment.py
│   ├── test_03_ner_models_and_regex.py
│   ├── test_04_profile_and_normalizer.py
│   ├── test_05_jd_parser_gliner25.py
│   ├── test_06_matching_features.py
│   ├── test_07_ranking_and_report.py
│   ├── test_08_api.py
│   ├── test_pipeline/                        # Standalone stage-by-stage inspection scripts
│   │   ├── 01_resume_to_profile.py
│   │   ├── 02_jd_parser.py
│   │   ├── 03_feature_extraction_15d.py
│   │   └── 04_full_end_to_end_ranking.py
│   ├── RUN_TESTS.md                          # Complete test & CLI command reference
│   └── run_all_tests.ps1                     # Full 28-test runner script
├── .gitignore
├── README.md
└── requirements.txt
```

---

## 🚀 Getting Started

### Prerequisites

- **Python 3.10+** (verified on Python 3.14.5 with PyTorch 2.11.0+cu128)
- **RAM:** 4 GB minimum (`--backend gliner`); 8 GB recommended (`--backend hybrid` with BERT v2)
- **Git**

### Installation

1. **Clone the repository:**
   ```powershell
   git clone https://github.com/amityadav13a-prog/edci_resume_screening1.git
   cd edci_resume_screening1
   ```

2. **Create and activate a virtual environment:**
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```

3. **Install dependencies:**
   ```powershell
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   ```

### Model Weights & Training Setup

1. **Train the Dual Ranking Model (`candidate_ranker.pkl`):**  
   Generates `models/ranker/candidate_ranker.pkl` and persists the train/test splits under `data/ranking/`:
   ```powershell
   .\.venv\Scripts\python.exe -m src.cli train-ranker --num-jds 120 --candidates-per-jd 20 --data-dir data/ranking
   ```
2. **Pretrained Hugging Face Models:** On first run, `urchade/gliner_small-v2.1`, `fastino/gliner2.5-base-v1`, and `sentence-transformers/all-MiniLM-L6-v2` download automatically from Hugging Face Hub into the local cache.
3. **Fine-Tuned BERT NER (`models/bert_resume_ner_v2`):** Large `.safetensors` weights (`411 MB`) are excluded by `.gitignore`. Place `model.safetensors` inside `models/bert_resume_ner_v2/` (or pass `--backend gliner` if running without BERT).

---

### Local Web UI & API Hosting (For Team Testing)
```powershell
# Terminal 1: Start local FastAPI server + browser test console at http://127.0.0.1:8000
.\.venv\Scripts\uvicorn.exe src.api:app --host 0.0.0.0 --port 8000 --workers 1

# Terminal 2 (optional): Share temporary HTTPS URL over WhatsApp via Cloudflare Quick Tunnel
cloudflared tunnel --url http://127.0.0.1:8000
```

## 📡 CLI & Output Reference

| Command | Purpose |
|---|---|
| `extract-resume` | Extract normalized `CandidateProfile` JSON from a single `.pdf` / `.docx` / `.txt` |
| `extract-jd` | Parse & normalize a `.txt` / `.pdf` / `.docx` JD via **GLiNER 2.5** |
| `train-ranker` | Train `LGBMRegressor` + `LGBMRanker` and save `models/ranker/candidate_ranker.pkl` |
| `rank-resumes` | Score & rank all resumes in a folder against a JD (configurable `--top-k`) |
| `generate-report` | Build the 8-page technical calibration & benchmark PDF report |

```powershell
# Extract normalized Student Profile
.\.venv\Scripts\python.exe -m src.cli extract-resume --resume data/raw/resumes/sample_resume4.pdf --backend hybrid

# Parse Job Description
.\.venv\Scripts\python.exe -m src.cli extract-jd --jd data/jds/sample_jd_ml.txt

# Rank all resumes in data/raw/resumes against a JD (Top 10)
.\.venv\Scripts\python.exe -m src.cli rank-resumes --jd data/jds/sample_jd_ml.txt --resumes-dir data/raw/resumes --top-k 10

# Regenerate technical justification PDF report
.\.venv\Scripts\python.exe -m src.cli generate-report --output reports/matching_ranking_report.pdf
```

<details>
<summary><b>Sample Ranked Candidate Output (JSON returned by <code>rank-resumes</code>)</b></summary>

```json
{
  "rank": 1,
  "candidate_id": "sample_resume4",
  "name": "John Huber",
  "source_file": "sample_resume4.pdf",
  "final_score": 60.43,
  "regression_score": 62.01,
  "lambdarank_score": 56.75,
  "matched_required_skills": [
    {"jd_skill": "SASS", "resume_skill": "CSS", "method": "semantic", "similarity": 0.5311},
    {"jd_skill": "jQuery", "resume_skill": "Javascript", "method": "semantic", "similarity": 0.6728},
    {"jd_skill": "JavaScript", "resume_skill": "Javascript", "method": "exact", "similarity": 1.0},
    {"jd_skill": "HTML", "resume_skill": "HTML5", "method": "semantic", "similarity": 0.7721},
    {"jd_skill": "CSS", "resume_skill": "CSS", "method": "exact", "similarity": 1.0},
    {"jd_skill": "responsive design standards", "resume_skill": "CSS", "method": "semantic", "similarity": 0.4355},
    {"jd_skill": "web design", "resume_skill": "CSS", "method": "semantic", "similarity": 0.549}
  ],
  "missing_required_skills": ["TypeScript", "front-end development", "cross-browser compatibility"],
  "matched_preferred_skills": [],
  "experience_ref": {"candidate_years": 10.5, "required_min_years": 3, "status": "meets_requirement"},
  "education_ref": {"candidate_level": 3, "candidate_level_label": "Master's", "required_level": 2, "status": "meets_or_exceeds"},
  "explanation": "Score 60.43/100 (70% Reg=62.01 + 30% LambdaRank=56.75). Required skills: 7/10 matched (2 exact, incl. 5 semantic [SASS~CSS (0.53), jQuery~Javascript (0.67), HTML~HTML5 (0.77)]). Missing required: TypeScript, front-end development, cross-browser compatibility. Preferred skills: 0/3 matched. Experience: 10.5 yrs vs 3+ yrs required (meets_requirement). Education: Master's vs Bachelor's (meets_or_exceeds)."
}
```

</details>

---

## 📊 Calibration, Benchmarks & Technical Report

All thresholds and model weights are backed by empirical sweeps saved in [`models/ranker/ranker_eval_report.json`](models/ranker/ranker_eval_report.json) (and optionally rendered locally into `reports/matching_ranking_report.pdf`):

### 1. Semantic Threshold Justification (tau_sem = 0.42)
Evaluated across **49 skill pairs** (`20` transferable positives + `29` hard proper-noun & cross-domain negatives such as `FastAPI ↔ EasyOCR = 0.4004`, `RAG ↔ Balsamiq = 0.3992`, `Python ↔ Sketch = 0.3872`):
- At `0.35`: `6/29` hard negatives leak (`Precision = 0.750`, `F1 = 0.8182`).
- At `0.40`: `1/29` leaks (`Precision = 0.9444`, `F1 = 0.8947`).
- At **`0.42`**: **`0/29` false positives (`Precision = 1.000`, `Recall = 0.800`, `F1 = 0.8889`)**, crediting genuine equivalents (`PyTorch ↔ TensorFlow = 0.4864`, `PostgreSQL ↔ SQL = 0.5085`, `OpenCV ↔ Computer Vision = 0.4519`, `Pandas ↔ NumPy = 0.4476`).

### 2. Held-Out Ranking Ablation (24 Unseen JDs, 480 Candidate Pairs)

| Model / Blend Configuration | NDCG@3 | NDCG@5 | NDCG@10 | MRR | Spearman ρ | RMSE | R² |
|---|---:|---:|---:|---:|---:|---:|---:|
| Exact Skill Overlap Baseline | 0.9156 | 0.9066 | 0.9159 | 0.9792 | 0.7886 | 18.058 | 0.4198 |
| LambdaRank Only (`0% Reg + 100% Rank`) | **1.0000** | 0.9984 | 0.9984 | **1.0000** | 0.9767 | 5.883 | 0.9384 |
| Regression Only (`100% Reg + 0% Rank`) | 0.9934 | 0.9982 | 0.9969 | **1.0000** | 0.9870 | **1.720** | **0.9947** |
| **70% Regression + 30% LambdaRank (Selected)** | 0.9948 | **0.9994** | **0.9986** | **1.0000** | **0.9882** | 2.397 | 0.9898 |

### 3. Live End-to-End Evaluation on 5 Unseen Sample PDF Resumes

- **Frontend Web Designer & Developer (`data/jds/sample_jd_web.txt`):** `#1 John Huber (60.43)` → `#2 Michelle Lopez (12.17)` → `#3 Robert Cooper (10.67)`
- **ML & GenAI Engineer (`data/jds/sample_jd_ml.txt`):** `#1 John Huber (12.45)` → `#2 Michelle Lopez (11.99)` → `#3 Robert Cooper (10.91)`

> **Dataset Note:** `data/ranking/` contains domain-synthetic JD/applicant splits (`96` train JDs / `24` test JDs) used to bootstrap `candidate_ranker.pkl` without exposing or training on the 5 sample PDFs. Once real recruiter shortlist logs (`(JD, Resume, Shortlisted/Score)`) are collected in production, retrain directly on those JSONL records using `train-ranker`.

---

## 🧪 Testing & Stage Inspection

### Run the Complete Automated Suite (31 Tests)
```powershell
.\tests\run_all_tests.ps1
```
Verified **`31 passed`** across `tests/test_00` through `tests/test_08` covering PDF ingestion, dataset noise cleaning, BIO conversion, BERT `word_ids()` subword alignment, regex/NER models, normalization, GLiNER 2.5 JD parsing, 15-D feature calibration, 70/30 ranking, PDF report verification, and the FastAPI server + browser UI.

### Run Standalone Stage-by-Stage Scripts (`tests/test_pipeline/`)
Each script includes runnable syntax comments at the bottom of the file:
```powershell
# Stage 1: Real Resume PDF -> Full Normalized Student Profile
.\.venv\Scripts\python.exe tests\test_pipeline\01_resume_to_profile.py

# Stage 2: Job Description -> GLiNER 2.5 Normalized JD Profile
.\.venv\Scripts\python.exe tests\test_pipeline\02_jd_parser.py

# Stage 3: Pre-Ranking -> 15-D Feature Vector + MatchEvidence
.\.venv\Scripts\python.exe tests\test_pipeline\03_feature_extraction_15d.py

# Stage 4: Full End-to-End Pipeline -> Top-N Ranked Output + Explanations
.\.venv\Scripts\python.exe tests\test_pipeline\04_full_end_to_end_ranking.py --top-k 5
```

---

## 🗺️ Roadmap

- [x] Kaggle resume NER cleaning, BIO conversion & BERT `word_ids()` alignment
- [x] 3-Model Hybrid Resume NER (`GLiNER + BERT v2 + Regex`) & rich profile normalizer
- [x] Zero-shot GLiNER 2.5 JD parser (`required` vs `preferred` skills, YoE, education)
- [x] Calibrated `all-MiniLM-L6-v2` semantic matcher (`tau_sem = 0.42`) & 15-D feature extractor
- [x] `LGBMRegressor + LGBMRanker` (`70/30` blend) with requirement-level explanations
- [x] Automated 8-page technical justification PDF report (`reports/matching_ranking_report.pdf`)
- [ ] FastAPI microservice wrapper (`POST /extract-resume`, `POST /parse-jd`, `POST /rank`) for Next.js integration
- [ ] PostgreSQL (`JSONB` + `pgvector`) & Redis async worker persistence
- [ ] Real HR shortlist/reject feedback loop for continuous `candidate_ranker.pkl` retraining
