"""Local FastAPI server & executive interactive console for Resume & JD Matching + Ranking."""

from __future__ import annotations

import os
import tempfile
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse

from src.jd import parse_job_description, parse_job_description_file
from src.matching import SemanticEmbedder
from src.profile.extractor import build_ner_engine, extract_profile_from_file
from src.ranking import CandidateRanker, DEFAULT_RANKER_PATH, train_and_save_ranker

_ENGINE_ROOT = Path(__file__).resolve().parent.parent
SUPPORTED_EXTS = {".pdf", ".docx", ".txt", ".md", ".json"}
SAMPLE_RESUMES_DIR = _ENGINE_ROOT / "data/raw/resumes"
SAMPLE_JDS_DIR = _ENGINE_ROOT / "data/jds"

app = FastAPI(
    title="Resume Matching & Candidate Ranking API",
    description="100% local Resume NER, GLiNER 2.5 JD Parser, 15-D Semantic Matching & 70/30 LambdaRank+Regressor Engine",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class _EngineRegistry:
    """Lazy singleton cache for heavy ML models."""

    def __init__(self) -> None:
        self.ner_engines: Dict[str, Any] = {}
        self.embedder: Optional[SemanticEmbedder] = None
        self.ranker: Optional[CandidateRanker] = None

    def get_ner(self, backend: str = "hybrid"):
        if backend not in {"hybrid", "gliner", "bert"}:
            raise HTTPException(status_code=400, detail=f"Unsupported NER backend: {backend}")
        if backend not in self.ner_engines:
            self.ner_engines[backend] = build_ner_engine(backend)
        return self.ner_engines[backend]

    def get_embedder(self) -> SemanticEmbedder:
        if self.embedder is None:
            self.embedder = SemanticEmbedder()
        return self.embedder

    def get_ranker(self) -> CandidateRanker:
        if self.ranker is None:
            emb = self.get_embedder()
            if not Path(DEFAULT_RANKER_PATH).exists():
                train_and_save_ranker(output_path=DEFAULT_RANKER_PATH, embedder=emb)
            self.ranker = CandidateRanker.load(DEFAULT_RANKER_PATH, embedder=emb)
        return self.ranker


_REGISTRY = _EngineRegistry()


def _save_upload_temp(upload: UploadFile) -> Path:
    suffix = Path(upload.filename or "file.txt").suffix.lower()
    if suffix not in SUPPORTED_EXTS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{suffix}' for '{upload.filename}'. Allowed: {sorted(SUPPORTED_EXTS)}",
        )
    content = upload.file.read()
    if not content:
        raise HTTPException(status_code=400, detail=f"Uploaded file '{upload.filename}' is empty.")
    fd, tmp_name = tempfile.mkstemp(suffix=suffix)
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(content)
    except Exception:
        Path(tmp_name).unlink(missing_ok=True)
        raise
    return Path(tmp_name)


_TEST_UI_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light dark">
  <script>
    try {
      const savedScheme = localStorage.getItem("color-scheme");
      if (savedScheme === "light" || savedScheme === "dark") {
        document.querySelector('meta[name="color-scheme"]').content = savedScheme;
      }
    } catch (_) {}
  </script>
  <title>Resume Matching &amp; Candidate Ranking Studio</title>
  <style>
    :root {
      --bg-light: #f1f5f9;
      --bg-dark: #090d16;
      --surface-light: #ffffff;
      --surface-dark: #111827;
      --surface-2-light: #f8fafc;
      --surface-2-dark: #1e293b;
      --border-light: #e2e8f0;
      --border-dark: #283548;
      --text-light: #0f172a;
      --text-dark: #f8fafc;
      --muted-light: #475569;
      --muted-dark: #94a3b8;
      --brand-light: #2563eb;
      --brand-dark: #3b82f6;
      --brand-soft-light: #eff6ff;
      --brand-soft-dark: #172554;
      --teal-light: #0d9488;
      --teal-dark: #2dd4bf;
      --ok-bg-light: #dcfce7;
      --ok-bg-dark: #064e3b;
      --ok-text-light: #166534;
      --ok-text-dark: #6ee7b7;
      --sem-bg-light: #dbeafe;
      --sem-bg-dark: #1e3a8a;
      --sem-text-light: #1e40af;
      --sem-text-dark: #93c5fd;
      --miss-bg-light: #fee2e2;
      --miss-bg-dark: #7f1d1d;
      --miss-text-light: #991b1b;
      --miss-text-dark: #fca5a5;
      --gold-bg-light: #fef3c7;
      --gold-bg-dark: #78350f;
      --gold-text-light: #92400e;
      --gold-text-dark: #fcd34d;

      --bg: var(--bg-light);
      --surface: var(--surface-light);
      --surface-2: var(--surface-2-light);
      --border: var(--border-light);
      --text: var(--text-light);
      --muted: var(--muted-light);
      --brand: var(--brand-light);
      --brand-soft: var(--brand-soft-light);
      --teal: var(--teal-light);
      --ok-bg: var(--ok-bg-light);
      --ok-text: var(--ok-text-light);
      --sem-bg: var(--sem-bg-light);
      --sem-text: var(--sem-text-light);
      --miss-bg: var(--miss-bg-light);
      --miss-text: var(--miss-text-light);
      --gold-bg: var(--gold-bg-light);
      --gold-text: var(--gold-text-light);

      color-scheme: light dark;
      accent-color: var(--brand);
    }

    @media (prefers-color-scheme: dark) {
      :root {
        --bg: var(--bg-dark);
        --surface: var(--surface-dark);
        --surface-2: var(--surface-2-dark);
        --border: var(--border-dark);
        --text: var(--text-dark);
        --muted: var(--muted-dark);
        --brand: var(--brand-dark);
        --brand-soft: var(--brand-soft-dark);
        --teal: var(--teal-dark);
        --ok-bg: var(--ok-bg-dark);
        --ok-text: var(--ok-text-dark);
        --sem-bg: var(--sem-bg-dark);
        --sem-text: var(--sem-text-dark);
        --miss-bg: var(--miss-bg-dark);
        --miss-text: var(--miss-text-dark);
        --gold-bg: var(--gold-bg-dark);
        --gold-text: var(--gold-text-dark);
      }
    }

    :root:has(> head > meta[name="color-scheme"][content="dark"]) {
      color-scheme: dark;
    }
    :root:has(> head > meta[name="color-scheme"][content="light"]) {
      color-scheme: light;
    }

    @supports (color: light-dark(white, black)) {
      :root {
        --bg: light-dark(var(--bg-light), var(--bg-dark));
        --surface: light-dark(var(--surface-light), var(--surface-dark));
        --surface-2: light-dark(var(--surface-2-light), var(--surface-2-dark));
        --border: light-dark(var(--border-light), var(--border-dark));
        --text: light-dark(var(--text-light), var(--text-dark));
        --muted: light-dark(var(--muted-light), var(--muted-dark));
        --brand: light-dark(var(--brand-light), var(--brand-dark));
        --brand-soft: light-dark(var(--brand-soft-light), var(--brand-soft-dark));
        --teal: light-dark(var(--teal-light), var(--teal-dark));
        --ok-bg: light-dark(var(--ok-bg-light), var(--ok-bg-dark));
        --ok-text: light-dark(var(--ok-text-light), var(--ok-text-dark));
        --sem-bg: light-dark(var(--sem-bg-light), var(--sem-bg-dark));
        --sem-text: light-dark(var(--sem-text-light), var(--sem-text-dark));
        --miss-bg: light-dark(var(--miss-bg-light), var(--miss-bg-dark));
        --miss-text: light-dark(var(--miss-text-light), var(--miss-text-dark));
        --gold-bg: light-dark(var(--gold-bg-light), var(--gold-bg-dark));
        --gold-text: light-dark(var(--gold-text-light), var(--gold-text-dark));
      }
    }

    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }

    .shell {
      max-width: 1220px;
      margin-inline: auto;
      padding: 1.5rem 1.25rem 3rem;
    }

    /* Top Bar */
    .topbar {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
      padding: 1.15rem 1.4rem;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      margin-block-end: 1.25rem;
      box-shadow: 0 4px 20px rgb(15 23 42 / 0.05);
    }
    .brand-wrap {
      display: flex;
      align-items: center;
      gap: 0.9rem;
    }
    .brand-icon {
      width: 44px;
      height: 44px;
      border-radius: 11px;
      background: linear-gradient(135deg, var(--brand), var(--teal));
      color: #ffffff;
      display: grid;
      place-items: center;
      font-weight: 800;
      font-size: 1.1rem;
      flex-shrink: 0;
    }
    h1 {
      font-size: 1.32rem;
      letter-spacing: -0.02em;
      margin: 0;
    }
    .subtitle {
      margin: 0.15rem 0 0;
      font-size: 0.86rem;
      color: var(--muted);
    }
    .nav-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.55rem;
    }
    .nav-link, .ghost-btn {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      min-height: 40px;
      padding: 0.45rem 0.85rem;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface-2);
      color: var(--text);
      text-decoration: none;
      font-size: 0.85rem;
      font-weight: 600;
      cursor: pointer;
    }
    .nav-link:hover, .ghost-btn:hover { border-color: var(--brand); }

    /* Pipeline Banner */
    .pipeline-strip {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      padding: 0.75rem 1.1rem;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      margin-block-end: 1.25rem;
      font-size: 0.8rem;
      color: var(--muted);
    }
    .stage-pill {
      padding: 0.25rem 0.6rem;
      border-radius: 999px;
      background: var(--brand-soft);
      color: var(--brand);
      font-weight: 600;
      border: 1px solid transparent;
    }
    .stage-arrow { opacity: 0.55; font-weight: 700; }

    /* Main Workspace Cards */
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 1.35rem;
      margin-block-end: 1.25rem;
      box-shadow: 0 2px 12px rgb(15 23 42 / 0.04);
    }
    .card-header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
      margin-block-end: 1rem;
    }
    .card-title {
      font-size: 1.05rem;
      font-weight: 700;
      margin: 0;
    }
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 1.25rem;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
      margin-block-end: 1rem;
    }
    label {
      font-weight: 600;
      font-size: 0.88rem;
    }
    .hint {
      font-size: 0.8rem;
      color: var(--muted);
    }
    textarea, input[type="number"], input[type="file"] {
      font: inherit;
      font-size: max(1rem, 0.94em);
      padding: 0.65rem 0.8rem;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--surface-2);
      color: var(--text);
      min-height: 44px;
    }
    textarea { min-height: 175px; resize: vertical; line-height: 1.48; }
    input:focus-visible, textarea:focus-visible, button:focus-visible, .table-wrapper:focus-visible {
      outline: 3px solid var(--brand);
      outline-offset: 2px;
    }

    /* Dropzone */
    .dropzone {
      border: 2px dashed var(--border);
      border-radius: 10px;
      background: var(--surface-2);
      padding: 1rem;
      transition: border-color 0.15s ease, background-color 0.15s ease;
    }
    .dropzone.drag-active {
      border-color: var(--brand);
      background: var(--brand-soft);
    }
    .file-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem;
      margin-block-start: 0.65rem;
    }
    .file-chip {
      font-size: 0.78rem;
      font-weight: 600;
      padding: 0.22rem 0.55rem;
      border-radius: 6px;
      background: var(--surface);
      border: 1px solid var(--border);
    }

    .checkbox-row {
      display: flex;
      align-items: center;
      gap: 0.55rem;
      padding: 0.65rem 0.85rem;
      border-radius: 8px;
      background: var(--surface-2);
      border: 1px solid var(--border);
      margin-block-end: 1rem;
    }
    .checkbox-row input[type="checkbox"] { width: 1.15rem; height: 1.15rem; }
    .checkbox-row label { font-weight: 500; font-size: 0.88rem; cursor: pointer; }

    .btn-row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
    button.primary {
      font: inherit;
      font-weight: 700;
      font-size: 0.95rem;
      min-height: 46px;
      padding: 0.65rem 1.4rem;
      border-radius: 9px;
      border: 0;
      cursor: pointer;
      color: #ffffff;
      background: linear-gradient(135deg, var(--brand), #1d4ed8);
      box-shadow: 0 4px 14px rgb(37 99 235 / 0.28);
    }
    button.primary:disabled { opacity: 0.65; cursor: wait; }

    /* Progress Bar (Modern Web Guidance compliant) */
    .progress-wrap {
      padding: 0.95rem 1.15rem;
      border-radius: 10px;
      background: var(--surface);
      border: 1px solid var(--border);
      margin-block-end: 1.25rem;
    }
    .status-line {
      font-size: 0.9rem;
      font-weight: 600;
      margin-block-end: 0.5rem;
    }
    progress.run-progress {
      appearance: none;
      border: 0 solid;
      overflow: clip;
      inline-size: 100%;
      block-size: 8px;
      border-radius: 1e5px;
      background: var(--surface-2);
      container-type: inline-size;
      --progress-bar-indeterminate-size: 32%;
      --progress-bar-indeterminate-animation-duration: 1.4s;
    }
    @media (prefers-reduced-motion: reduce) {
      progress.run-progress { --progress-bar-indeterminate-animation-duration: 8s; }
    }
    progress.run-progress::-webkit-progress-bar { background: transparent; }
    progress.run-progress::-webkit-progress-value {
      background: linear-gradient(90deg, var(--brand), var(--teal));
      border-radius: 1e5px;
      transition: inline-size 0.3s;
    }
    progress.run-progress::-moz-progress-bar {
      background: linear-gradient(90deg, var(--brand), var(--teal));
      border-radius: 1e5px;
      transition: inline-size 0.3s;
    }
    progress.run-progress:indeterminate::-webkit-progress-value {
      animation: progress-indet var(--progress-bar-indeterminate-animation-duration) infinite linear;
    }
    progress.run-progress:indeterminate::-moz-progress-bar {
      animation: progress-indet var(--progress-bar-indeterminate-animation-duration) infinite linear;
    }
    @keyframes progress-indet {
      from, to { inline-size: var(--progress-bar-indeterminate-size); margin-right: auto; }
      from { translate: -100%; }
      to { translate: 100cqi; }
    }

    /* KPI Strip */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 0.9rem;
      margin-block-end: 1.25rem;
    }
    .kpi-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 0.95rem 1.1rem;
    }
    .kpi-label {
      font-size: 0.78rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--muted);
    }
    .kpi-value {
      font-size: 1.55rem;
      font-weight: 800;
      margin-block-start: 0.25rem;
      letter-spacing: -0.02em;
    }
    .kpi-sub { font-size: 0.78rem; color: var(--muted); margin-block-start: 0.15rem; }

    /* Pills & Badges */
    .pill {
      display: inline-block;
      padding: 0.18rem 0.52rem;
      border-radius: 6px;
      font-size: 0.77rem;
      font-weight: 600;
      margin: 0.12rem 0.22rem 0.12rem 0;
    }
    .pill-exact { background: var(--ok-bg); color: var(--ok-text); }
    .pill-sem { background: var(--sem-bg); color: var(--sem-text); }
    .pill-miss { background: var(--miss-bg); color: var(--miss-text); }
    .pill-gold { background: var(--gold-bg); color: var(--gold-text); }
    .pill-neutral { background: var(--surface-2); color: var(--muted); border: 1px solid var(--border); }

    /* View Tabs */
    .tabs-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-block-end: 1rem;
    }
    .tab-btn {
      min-height: 38px;
      padding: 0.4rem 0.9rem;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface-2);
      color: var(--text);
      font-weight: 600;
      font-size: 0.85rem;
      cursor: pointer;
    }
    .tab-btn[aria-selected="true"] {
      background: var(--brand);
      color: #ffffff;
      border-color: var(--brand);
    }

    /* Candidate Leaderboard Cards */
    .cand-list { display: flex; flex-direction: column; gap: 0.95rem; }
    .cand-card {
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 1.05rem 1.15rem;
    }
    .cand-card.top-1 {
      border-color: var(--brand);
      box-shadow: 0 4px 18px rgb(37 99 235 / 0.12);
    }
    .cand-top {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 0.8rem;
      margin-block-end: 0.8rem;
    }
    .cand-identity { display: flex; align-items: center; gap: 0.75rem; }
    .rank-badge {
      min-width: 42px;
      height: 42px;
      border-radius: 10px;
      display: grid;
      place-items: center;
      font-weight: 800;
      font-size: 1rem;
      background: var(--brand-soft);
      color: var(--brand);
    }
    .rank-badge.rank-1 { background: var(--gold-bg); color: var(--gold-text); }
    .cand-name { font-size: 1.05rem; font-weight: 700; margin: 0; }
    .cand-score-box { min-width: 210px; text-align: right; }
    .score-num { font-size: 1.35rem; font-weight: 800; color: var(--brand); }
    progress.score-bar {
      appearance: none;
      border: 0 solid;
      overflow: clip;
      inline-size: 100%;
      block-size: 7px;
      border-radius: 1e5px;
      background: var(--border);
      margin-block: 0.25rem;
    }
    progress.score-bar::-webkit-progress-bar { background: transparent; }
    progress.score-bar::-webkit-progress-value { background: linear-gradient(90deg, var(--brand), var(--teal)); border-radius: 1e5px; }
    progress.score-bar::-moz-progress-bar { background: linear-gradient(90deg, var(--brand), var(--teal)); border-radius: 1e5px; }

    .cand-meta-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 0.75rem;
      margin-block-end: 0.7rem;
    }
    .section-kicker {
      font-size: 0.74rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--muted);
      margin-block-end: 0.25rem;
    }
    .explanation-box {
      font-size: 0.85rem;
      color: var(--text);
      padding: 0.6rem 0.8rem;
      border-radius: 8px;
      background: var(--surface);
      border: 1px solid var(--border);
    }

    /* Feature Drawer */
    .feat-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 0.5rem 1rem;
      margin-block-start: 0.65rem;
      padding: 0.75rem;
      background: var(--surface);
      border-radius: 8px;
      border: 1px solid var(--border);
      font-size: 0.79rem;
    }
    .feat-row { display: flex; justify-content: space-between; gap: 0.5rem; border-block-end: 1px dashed var(--border); padding-block: 0.2rem; }

    /* Responsive Table */
    .table-wrapper {
      overflow: auto;
      max-inline-size: 100%;
      max-block-size: 68vh;
      container-type: inline-size;
      border: 1px solid var(--border);
      border-radius: 10px;
    }
    table {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0;
      font-size: 0.86rem;
    }
    thead {
      position: sticky;
      inset-block-start: 0;
      z-index: 1;
      background: var(--surface-2);
    }
    th, td {
      text-align: left;
      padding: 0.68rem 0.75rem;
      border-block-end: 1px solid var(--border);
      vertical-align: top;
    }
    th { font-weight: 700; border-block-end: 2px solid var(--border); }
    @container (width < 640px) {
      table, thead, tbody, tr, th, td { display: block; }
      thead { display: none; }
      tr { margin-block-end: 0.9rem; border: 1px solid var(--border); border-radius: 8px; padding: 0.5rem; }
      td { border-block-end: none; padding: 0.35rem 0.5rem; }
      td::before { content: attr(data-label) ": "; font-weight: 700; color: var(--muted); }
    }

    pre {
      background: var(--surface-2);
      border: 1px solid var(--border);
      padding: 0.9rem;
      border-radius: 8px;
      overflow: auto;
      max-height: 400px;
      font-size: 0.8rem;
      margin: 0;
    }
  </style>
</head>
<body>
  <div class="shell">
    <header class="topbar">
      <div class="brand-wrap">
        <div class="brand-icon" aria-hidden="true">AI</div>
        <div>
          <h1>Resume Matching &amp; Candidate Ranking Studio</h1>
          <p class="subtitle">100% Local On-Premise Screening Engine &bull; Zero External LLM APIs &bull; Layout-Agnostic Extraction</p>
        </div>
      </div>
      <nav class="nav-actions" aria-label="Workspace controls and links">
        <button type="button" id="theme-toggle" class="ghost-btn" aria-live="polite">Theme: Auto</button>
        <a class="nav-link" href="/docs" target="_blank" rel="noopener">Swagger Docs</a>
        <a class="nav-link" href="/health" target="_blank" rel="noopener">API Health</a>
      </nav>
    </header>

    <div class="pipeline-strip" aria-label="Model pipeline overview">
      <span class="stage-pill">1. PyMuPDF + Hybrid NER (GLiNER + BERT v2)</span>
      <span class="stage-arrow">&rarr;</span>
      <span class="stage-pill">2. GLiNER 2.5 JD Parser</span>
      <span class="stage-arrow">&rarr;</span>
      <span class="stage-pill">3. all-MiniLM-L6-v2 15-D Matcher (&tau;=0.42)</span>
      <span class="stage-arrow">&rarr;</span>
      <span class="stage-pill">4. 70% Regression + 30% LambdaRank</span>
    </div>

    <section class="card" aria-labelledby="rank-form-heading">
      <div class="card-header">
        <h2 id="rank-form-heading" class="card-title">Screen &amp; Rank Applicants Against a Job Description</h2>
        <div class="btn-row">
          <button type="button" id="load-ml-btn" class="ghost-btn">Load Sample ML JD</button>
          <button type="button" id="load-web-btn" class="ghost-btn">Load Sample Web JD</button>
        </div>
      </div>

      <form id="rank-form" aria-labelledby="rank-form-heading">
        <div class="grid-2">
          <div>
            <div class="field">
              <label for="jd-text">1. Job Description Text</label>
              <textarea id="jd-text" name="jd_text" placeholder="Paste full Job Description here..."></textarea>
            </div>
            <div class="field">
              <label for="jd-file">Or Upload JD File (.txt, .pdf, .docx)</label>
              <input type="file" id="jd-file" name="jd_file" accept=".txt,.pdf,.docx,.md">
              <span class="hint">Uploaded JD file automatically takes priority over the text editor.</span>
            </div>
          </div>

          <div>
            <div class="field">
              <label for="resume-files">2. Applicant Resumes (.pdf, .docx, .txt)</label>
              <div id="resume-dropzone" class="dropzone">
                <input type="file" id="resume-files" name="resumes" multiple accept=".pdf,.docx,.txt,.md,.json" style="width:100%;">
                <div class="hint" style="margin-top:0.45rem;">Drag &amp; drop PDFs here or click above to select multiple resumes.</div>
                <div id="selected-file-chips" class="file-chips"></div>
              </div>
            </div>

            <div class="checkbox-row">
              <input type="checkbox" id="use-samples" name="use_sample_resumes" checked>
              <label for="use-samples">Include 5 built-in sample applicant PDFs (<code>data/raw/resumes/</code>)</label>
            </div>

            <div class="field">
              <label for="top-k">Shortlist Top-N Candidates</label>
              <input type="number" id="top-k" name="top_k" value="10" min="1" max="50" required>
              <span class="hint">Uses Hybrid NER (GLiNER + Fine-Tuned BERT v2 + Regex) automatically.</span>
            </div>
          </div>
        </div>

        <div class="btn-row">
          <button type="submit" id="submit-btn" class="primary">Extract Profiles &amp; Rank Candidates</button>
        </div>
      </form>
    </section>

    <div id="status-wrap" class="progress-wrap" hidden>
      <div id="status" class="status-line" role="status" aria-live="polite"></div>
      <progress id="run-progress" class="run-progress" aria-label="Matching progress" hidden></progress>
    </div>

    <section id="results-section" hidden>
      <div class="kpi-grid" id="kpi-grid"></div>
      <div class="card" id="jd-summary-card"></div>

      <div class="card">
        <div class="card-header">
          <h2 id="ranked-caption" class="card-title">Ranked Shortlist &amp; Requirement Audit</h2>
          <div class="tabs-bar" role="tablist" aria-label="Result view mode">
            <button type="button" role="tab" id="tab-cards" class="tab-btn" aria-selected="true" aria-controls="panel-cards">Candidate Cards</button>
            <button type="button" role="tab" id="tab-table" class="tab-btn" aria-selected="false" aria-controls="panel-table">Comparison Table</button>
            <button type="button" role="tab" id="tab-json" class="tab-btn" aria-selected="false" aria-controls="panel-json">Raw JSON</button>
          </div>
        </div>

        <div id="panel-cards" role="tabpanel" aria-labelledby="tab-cards" class="cand-list"></div>

        <div id="panel-table" role="tabpanel" aria-labelledby="tab-table" hidden>
          <div tabindex="0" role="region" aria-labelledby="ranked-caption" class="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Candidate</th>
                  <th>Final Score</th>
                  <th>Matched Required Skills</th>
                  <th>Missing Required</th>
                  <th>Exp &amp; Edu</th>
                  <th>Explanation</th>
                </tr>
              </thead>
              <tbody id="ranked-tbody"></tbody>
            </table>
          </div>
        </div>

        <div id="panel-json" role="tabpanel" aria-labelledby="tab-json" hidden>
          <div class="btn-row" style="margin-bottom:0.65rem;">
            <button type="button" id="copy-json-btn" class="ghost-btn">Copy JSON Payload</button>
          </div>
          <pre id="raw-json"></pre>
        </div>
      </div>
    </section>
  </div>

  <script>
    // Theme toggle strictly following modern-web-guidance dark-mode-toggle rules
    const themeMeta = document.querySelector('meta[name="color-scheme"]');
    const themeBtn = document.getElementById('theme-toggle');
    const darkMql = window.matchMedia('(prefers-color-scheme: dark)');

    function updateThemeBtnLabel() {
      const content = themeMeta.content;
      const effectiveDark = content === 'dark' || (content === 'light dark' && darkMql.matches);
      const isPinned = content === 'light' || content === 'dark';
      themeBtn.textContent = isPinned
        ? (effectiveDark ? 'Theme: Dark (Pinned)' : 'Theme: Light (Pinned)')
        : (effectiveDark ? 'Theme: Dark (Auto)' : 'Theme: Light (Auto)');
    }
    updateThemeBtnLabel();
    darkMql.addEventListener('change', updateThemeBtnLabel);
    window.addEventListener('storage', (e) => {
      if (e.key === 'color-scheme') {
        themeMeta.content = e.newValue || 'light dark';
        updateThemeBtnLabel();
      }
    });
    themeBtn.addEventListener('click', () => {
      const currentDark = themeMeta.content === 'dark' || (themeMeta.content === 'light dark' && darkMql.matches);
      const target = currentDark ? 'light' : 'dark';
      const systemMatchesTarget = (target === 'dark') === darkMql.matches;
      try {
        if (systemMatchesTarget) {
          localStorage.removeItem('color-scheme');
          themeMeta.content = 'light dark';
        } else {
          localStorage.setItem('color-scheme', target);
          themeMeta.content = target;
        }
      } catch (_) {
        themeMeta.content = systemMatchesTarget ? 'light dark' : target;
      }
      updateThemeBtnLabel();
    });

    // Elements & Tab switching
    let cachedSamples = null;
    const statusWrap = document.getElementById('status-wrap');
    const statusBox = document.getElementById('status');
    const progressEl = document.getElementById('run-progress');
    const jdTextEl = document.getElementById('jd-text');
    const submitBtn = document.getElementById('submit-btn');
    const resultsSec = document.getElementById('results-section');
    const kpiGrid = document.getElementById('kpi-grid');
    const jdSummaryCard = document.getElementById('jd-summary-card');
    const panelCards = document.getElementById('panel-cards');
    const panelTable = document.getElementById('panel-table');
    const panelJson = document.getElementById('panel-json');
    const rankedTbody = document.getElementById('ranked-tbody');
    const rawJsonEl = document.getElementById('raw-json');
    const resumeInput = document.getElementById('resume-files');
    const dropzone = document.getElementById('resume-dropzone');
    const fileChips = document.getElementById('selected-file-chips');

    const tabs = [
      [document.getElementById('tab-cards'), panelCards],
      [document.getElementById('tab-table'), panelTable],
      [document.getElementById('tab-json'), panelJson],
    ];
    tabs.forEach(([btn, panel]) => {
      btn.addEventListener('click', () => {
        tabs.forEach(([b, p]) => {
          const active = b === btn;
          b.setAttribute('aria-selected', active ? 'true' : 'false');
          p.hidden = !active;
        });
      });
    });

    function renderFileChips() {
      fileChips.replaceChildren();
      for (const f of resumeInput.files) {
        const chip = document.createElement('span');
        chip.className = 'file-chip';
        chip.textContent = f.name + ' (' + Math.max(1, Math.round(f.size / 1024)) + ' KB)';
        fileChips.appendChild(chip);
      }
    }
    resumeInput.addEventListener('change', renderFileChips);
    dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('drag-active'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag-active'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('drag-active');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        resumeInput.files = e.dataTransfer.files;
        renderFileChips();
      }
    });

    document.getElementById('copy-json-btn').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(rawJsonEl.textContent || '');
        document.getElementById('copy-json-btn').textContent = 'Copied!';
        setTimeout(() => { document.getElementById('copy-json-btn').textContent = 'Copy JSON Payload'; }, 1500);
      } catch (_) {}
    });

    async function ensureSamples() {
      if (cachedSamples) return cachedSamples;
      const res = await fetch('/samples');
      cachedSamples = await res.json();
      return cachedSamples;
    }

    async function loadSampleJd(keyword) {
      const data = await ensureSamples();
      const found = (data.sample_jds || []).find(j => j.filename.includes(keyword)) || (data.sample_jds || [])[0];
      if (found) {
        jdTextEl.value = found.text;
        statusWrap.hidden = false;
        progressEl.hidden = true;
        statusBox.textContent = 'Loaded sample JD: ' + found.filename;
      }
    }

    document.getElementById('load-ml-btn').addEventListener('click', () => loadSampleJd('ml'));
    document.getElementById('load-web-btn').addEventListener('click', () => loadSampleJd('web'));
    loadSampleJd('ml');

    function makePill(text, cls) {
      const span = document.createElement('span');
      span.className = 'pill ' + cls;
      span.textContent = text;
      return span;
    }

    function addKpi(label, value, sub) {
      const card = document.createElement('div');
      card.className = 'kpi-card';
      const l = document.createElement('div');
      l.className = 'kpi-label';
      l.textContent = label;
      const v = document.createElement('div');
      v.className = 'kpi-value';
      v.textContent = value;
      const s = document.createElement('div');
      s.className = 'kpi-sub';
      s.textContent = sub;
      card.append(l, v, s);
      kpiGrid.appendChild(card);
    }

    function renderResults(payload) {
      resultsSec.hidden = false;
      const jd = payload.parsed_jd || {};
      const cands = payload.ranked_candidates || [];
      const topScore = cands.length ? Number(cands[0].final_score).toFixed(2) + ' / 100' : 'N/A';
      const reqSkills = (jd.skills || {}).required || [];
      const prefSkills = (jd.skills || {}).preferred || [];

      kpiGrid.replaceChildren();
      addKpi('Applicants Scored', String(payload.total_applicants), 'Top ' + cands.length + ' shortlisted');
      addKpi('Top Match Score', topScore, cands.length ? cands[0].name : 'No candidates');
      addKpi('JD Requirements', reqSkills.length + ' req / ' + prefSkills.length + ' pref', 'GLiNER 2.5 zero-shot parse');
      addKpi('Ranking Blend', '70% / 30%', 'Regressor + LambdaRank (tau=0.42)');

      jdSummaryCard.replaceChildren();
      const hdr = document.createElement('div');
      hdr.className = 'card-header';
      const h = document.createElement('h2');
      h.className = 'card-title';
      h.textContent = 'Parsed JD: ' + (jd.job_title || 'Untitled Role') + (jd.company ? ' — ' + jd.company : '');
      hdr.appendChild(h);
      const meta = document.createElement('span');
      meta.className = 'hint';
      const exp = jd.experience || {};
      const loc = jd.location || {};
      meta.textContent = 'Min Exp: ' + (exp.minimum_years ?? 0) + '+ yrs | Edu: ' + (jd.education_level_label || 'Unspecified') + (loc.work_mode ? ' | ' + loc.work_mode : '');
      hdr.appendChild(meta);
      jdSummaryCard.appendChild(hdr);

      const reqRow = document.createElement('div');
      reqRow.style.marginBottom = '0.45rem';
      const reqLbl = document.createElement('strong');
      reqLbl.textContent = 'Required Skills: ';
      reqRow.appendChild(reqLbl);
      reqSkills.forEach(s => reqRow.appendChild(makePill(s, 'pill-sem')));
      jdSummaryCard.appendChild(reqRow);

      if (prefSkills.length) {
        const prefRow = document.createElement('div');
        const prefLbl = document.createElement('strong');
        prefLbl.textContent = 'Preferred Skills: ';
        prefRow.appendChild(prefLbl);
        prefSkills.forEach(s => prefRow.appendChild(makePill(s, 'pill-neutral')));
        jdSummaryCard.appendChild(prefRow);
      }

      // Render Candidate Cards + Table rows
      panelCards.replaceChildren();
      rankedTbody.replaceChildren();

      cands.forEach(c => {
        // 1. Card view
        const card = document.createElement('article');
        card.className = 'cand-card' + (c.rank === 1 ? ' top-1' : '');

        const top = document.createElement('div');
        top.className = 'cand-top';

        const ident = document.createElement('div');
        ident.className = 'cand-identity';
        const rBadge = document.createElement('div');
        rBadge.className = 'rank-badge' + (c.rank === 1 ? ' rank-1' : '');
        rBadge.textContent = '#' + c.rank;
        const nameBox = document.createElement('div');
        const nm = document.createElement('h3');
        nm.className = 'cand-name';
        nm.textContent = c.name || 'Unknown Candidate';
        const fn = document.createElement('div');
        fn.className = 'hint';
        const er = c.experience_ref || {};
        const ed = c.education_ref || {};
        fn.textContent = (c.source_file || '') + ' • Exp: ' + (er.candidate_years ?? 'Not specified') + ' yrs • Edu: ' + (ed.candidate_level_label || 'N/A');
        nameBox.append(nm, fn);
        ident.append(rBadge, nameBox);

        const sBox = document.createElement('div');
        sBox.className = 'cand-score-box';
        const sNum = document.createElement('div');
        sNum.className = 'score-num';
        sNum.textContent = Number(c.final_score).toFixed(2) + ' / 100';
        const sBar = document.createElement('progress');
        sBar.className = 'score-bar';
        sBar.max = 100;
        sBar.value = Math.max(0, Math.min(100, Number(c.final_score)));
        sBar.setAttribute('aria-label', (c.name || 'Candidate') + ' match score');
        const sSub = document.createElement('div');
        sSub.className = 'hint';
        sSub.textContent = 'Reg (70%): ' + Number(c.regression_score).toFixed(1) + ' • LambdaRank (30%): ' + Number(c.lambdarank_score).toFixed(1);
        sBox.append(sNum, sBar, sSub);

        top.append(ident, sBox);
        card.appendChild(top);

        const mGrid = document.createElement('div');
        mGrid.className = 'cand-meta-grid';

        const colMatched = document.createElement('div');
        const k1 = document.createElement('div');
        k1.className = 'section-kicker';
        k1.textContent = 'Matched Required Skills';
        colMatched.appendChild(k1);
        if ((c.matched_required_skills || []).length === 0) {
          colMatched.appendChild(makePill('None matched', 'pill-neutral'));
        } else {
          c.matched_required_skills.forEach(m => {
            const lbl = m.method === 'exact'
              ? m.jd_skill + ' (exact)'
              : m.jd_skill + ' ~ ' + m.resume_skill + ' (' + Number(m.similarity).toFixed(2) + ')';
            colMatched.appendChild(makePill(lbl, m.method === 'exact' ? 'pill-exact' : 'pill-sem'));
          });
        }

        const colMissing = document.createElement('div');
        const k2 = document.createElement('div');
        k2.className = 'section-kicker';
        k2.textContent = 'Missing Required Skills';
        colMissing.appendChild(k2);
        if ((c.missing_required_skills || []).length === 0) {
          colMissing.appendChild(makePill('All required matched', 'pill-exact'));
        } else {
          c.missing_required_skills.forEach(s => colMissing.appendChild(makePill(s, 'pill-miss')));
        }

        mGrid.append(colMatched, colMissing);
        card.appendChild(mGrid);

        const expBox = document.createElement('div');
        expBox.className = 'explanation-box';
        expBox.textContent = c.explanation || '';
        card.appendChild(expBox);

        const det = document.createElement('details');
        det.style.marginTop = '0.6rem';
        const sum = document.createElement('summary');
        sum.style.cursor = 'pointer';
        sum.style.fontSize = '0.82rem';
        sum.style.fontWeight = '600';
        sum.textContent = 'Inspect 15-Dimensional Feature Vector';
        const fGrid = document.createElement('div');
        fGrid.className = 'feat-grid';
        Object.entries(c.features || {}).forEach(([fname, fval]) => {
          const r = document.createElement('div');
          r.className = 'feat-row';
          const fk = document.createElement('span');
          fk.textContent = fname;
          const fv = document.createElement('strong');
          fv.textContent = Number(fval).toFixed(4);
          r.append(fk, fv);
          fGrid.appendChild(r);
        });
        det.append(sum, fGrid);
        card.appendChild(det);

        panelCards.appendChild(card);

        // 2. Table row
        const tr = document.createElement('tr');
        const tdRank = document.createElement('td');
        tdRank.dataset.label = 'Rank';
        const strongRank = document.createElement('strong');
        strongRank.textContent = '#' + c.rank;
        tdRank.appendChild(strongRank);
        tr.appendChild(tdRank);

        const tdName = document.createElement('td');
        tdName.dataset.label = 'Candidate';
        const tnm = document.createElement('strong');
        tnm.textContent = c.name || 'Unknown';
        const tfn = document.createElement('div');
        tfn.className = 'hint';
        tfn.textContent = c.source_file || '';
        tdName.append(tnm, tfn);
        tr.appendChild(tdName);

        const tdScore = document.createElement('td');
        tdScore.dataset.label = 'Final Score';
        const tsb = document.createElement('strong');
        tsb.style.color = 'var(--brand)';
        tsb.textContent = Number(c.final_score).toFixed(2);
        const tsub = document.createElement('div');
        tsub.className = 'hint';
        tsub.textContent = 'Reg ' + Number(c.regression_score).toFixed(1) + ' | Rank ' + Number(c.lambdarank_score).toFixed(1);
        tdScore.append(tsb, tsub);
        tr.appendChild(tdScore);

        const tdMatched = document.createElement('td');
        tdMatched.dataset.label = 'Matched Required';
        if ((c.matched_required_skills || []).length === 0) {
          tdMatched.textContent = 'None';
        } else {
          c.matched_required_skills.forEach(m => {
            const label = m.method === 'exact'
              ? m.jd_skill + ' (exact)'
              : m.jd_skill + ' ~ ' + m.resume_skill + ' (' + Number(m.similarity).toFixed(2) + ')';
            tdMatched.appendChild(makePill(label, m.method === 'exact' ? 'pill-exact' : 'pill-sem'));
          });
        }
        tr.appendChild(tdMatched);

        const tdMiss = document.createElement('td');
        tdMiss.dataset.label = 'Missing Required';
        if ((c.missing_required_skills || []).length === 0) {
          tdMiss.textContent = 'None';
        } else {
          c.missing_required_skills.forEach(s => tdMiss.appendChild(makePill(s, 'pill-miss')));
        }
        tr.appendChild(tdMiss);

        const tdExp = document.createElement('td');
        tdExp.dataset.label = 'Exp & Edu';
        const l1 = document.createElement('div');
        l1.textContent = 'Exp: ' + (er.candidate_years ?? 'N/A') + ' vs ' + (er.required_min_years ?? '0') + '+ yrs';
        const l2 = document.createElement('div');
        l2.className = 'hint';
        l2.textContent = 'Edu: ' + (ed.candidate_level_label || 'N/A') + ' vs ' + (ed.required_level_label || 'N/A');
        tdExp.append(l1, l2);
        tr.appendChild(tdExp);

        const tdExpText = document.createElement('td');
        tdExpText.dataset.label = 'Explanation';
        tdExpText.textContent = c.explanation || '';
        tr.appendChild(tdExpText);

        rankedTbody.appendChild(tr);
      });

      rawJsonEl.textContent = JSON.stringify(payload, null, 2);
    }

    document.getElementById('rank-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      submitBtn.disabled = true;
      statusWrap.hidden = false;
      progressEl.hidden = false;
      progressEl.removeAttribute('value');
      statusBox.textContent = 'Step 1/3: Parsing JD (GLiNER 2.5) & extracting Resume Profiles (Hybrid NER)...';
      try {
        const fd = new FormData();
        const jdFileInput = document.getElementById('jd-file');
        if (jdFileInput.files && jdFileInput.files.length > 0) {
          fd.append('jd_file', jdFileInput.files[0]);
        } else {
          fd.append('jd_text', jdTextEl.value);
        }
        for (const f of resumeInput.files) {
          fd.append('resumes', f);
        }
        fd.append('use_sample_resumes', document.getElementById('use-samples').checked ? 'true' : 'false');
        fd.append('top_k', document.getElementById('top-k').value);
        fd.append('backend', 'hybrid');

        const resp = await fetch('/rank', { method: 'POST', body: fd });
        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data.detail || 'Request failed with HTTP ' + resp.status);
        }
        progressEl.value = 1;
        progressEl.max = 1;
        statusBox.textContent = 'Screening complete! Evaluated ' + data.total_applicants + ' candidate(s) and ranked Top ' + data.ranked_candidates.length + '.';
        renderResults(data);
      } catch (err) {
        progressEl.hidden = true;
        statusBox.textContent = 'Error: ' + err.message;
      } finally {
        submitBtn.disabled = false;
      }
    });
  </script>
</body>
</html>
"""


@app.get("/", response_class=HTMLResponse)
def home() -> HTMLResponse:
    """Serve the built-in interactive browser testing console."""
    return HTMLResponse(content=_TEST_UI_HTML)


@app.get("/health")
def health() -> Dict[str, Any]:
    """Check server readiness and available sample/model files."""
    sample_resumes = sorted(p for p in SAMPLE_RESUMES_DIR.glob("*.pdf")) if SAMPLE_RESUMES_DIR.exists() else []
    sample_jds = sorted(p for p in SAMPLE_JDS_DIR.glob("*.txt")) if SAMPLE_JDS_DIR.exists() else []
    return {
        "status": "ok",
        "ranker_pickle_exists": Path(DEFAULT_RANKER_PATH).exists(),
        "bert_v2_weights_exists": (_ENGINE_ROOT / "models/bert_resume_ner_v2/model.safetensors").exists(),
        "sample_resumes_count": len(sample_resumes),
        "sample_jds_count": len(sample_jds),
    }


@app.get("/samples")
def list_samples() -> Dict[str, Any]:
    """Return built-in sample JDs and resume filenames for quick testing."""
    jds = []
    if SAMPLE_JDS_DIR.exists():
        for p in sorted(SAMPLE_JDS_DIR.glob("*.txt")):
            jds.append({"filename": p.name, "text": p.read_text(encoding="utf-8")})
    resumes = [p.name for p in sorted(SAMPLE_RESUMES_DIR.glob("*.pdf"))] if SAMPLE_RESUMES_DIR.exists() else []
    return {"sample_jds": jds, "sample_resumes": resumes}


@app.post("/extract-resume")
def api_extract_resume(
    file: UploadFile = File(...),
    backend: str = Form("hybrid"),
) -> Dict[str, Any]:
    """Extract and normalize a structured CandidateProfile from an uploaded resume file."""
    tmp_path = _save_upload_temp(file)
    try:
        ner = _REGISTRY.get_ner(backend)
        prof = extract_profile_from_file(
            tmp_path,
            ner_engine=ner,
            candidate_id=Path(file.filename or tmp_path.name).stem,
            backend_name=backend,
        )
        result = prof.to_normalized_dict()
        result["normalized_profile"]["source_file"] = file.filename or tmp_path.name
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        tmp_path.unlink(missing_ok=True)


@app.post("/parse-jd")
def api_parse_jd(
    jd_text: Optional[str] = Form(None),
    jd_file: Optional[UploadFile] = File(None),
) -> Dict[str, Any]:
    """Parse & normalize a Job Description from text or uploaded .txt/.pdf/.docx file."""
    if jd_file is not None and jd_file.filename:
        tmp_path = _save_upload_temp(jd_file)
        try:
            return parse_job_description_file(tmp_path)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        finally:
            tmp_path.unlink(missing_ok=True)

    if jd_text and jd_text.strip():
        return parse_job_description(jd_text)

    raise HTTPException(status_code=400, detail="Provide either jd_text or jd_file.")


@app.post("/rank")
def api_rank_candidates(
    jd_text: Optional[str] = Form(None),
    jd_file: Optional[UploadFile] = File(None),
    resumes: List[UploadFile] = File(default=[]),
    use_sample_resumes: bool = Form(False),
    top_k: int = Form(10),
    backend: str = Form("hybrid"),
) -> Dict[str, Any]:
    """Rank uploaded (and/or sample) resumes against a JD via 70% Regression + 30% LambdaRank."""
    if top_k < 1:
        raise HTTPException(status_code=400, detail="top_k must be >= 1.")

    parsed_jd = api_parse_jd(jd_text=jd_text, jd_file=jd_file)
    ner = _REGISTRY.get_ner(backend)
    profiles = []

    for upload in resumes:
        if not upload.filename:
            continue
        tmp_path = _save_upload_temp(upload)
        try:
            prof = extract_profile_from_file(
                tmp_path,
                ner_engine=ner,
                candidate_id=Path(upload.filename or tmp_path.name).stem,
                backend_name=backend,
            )
            prof.filename = upload.filename
            if prof.normalized_profile:
                prof.normalized_profile["source_file"] = upload.filename
            profiles.append(prof)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=f"{upload.filename}: {exc}") from exc
        finally:
            tmp_path.unlink(missing_ok=True)

    if use_sample_resumes and SAMPLE_RESUMES_DIR.exists():
        for p in sorted(SAMPLE_RESUMES_DIR.glob("*.pdf")):
            profiles.append(extract_profile_from_file(p, ner_engine=ner, backend_name=backend))

    if not profiles:
        raise HTTPException(
            status_code=400,
            detail="No resumes provided. Upload at least one resume file or set use_sample_resumes=true.",
        )

    ranker = _REGISTRY.get_ranker()
    ranked = ranker.rank_candidates(jd=parsed_jd, candidates=profiles, top_k=top_k)

    return {
        "parsed_jd": parsed_jd,
        "total_applicants": len(profiles),
        "top_k": top_k,
        "backend": backend,
        "blend_weights": {"regression": ranker.reg_weight, "lambdarank": ranker.rank_weight},
        "ranked_candidates": [r.to_dict() for r in ranked],
    }
