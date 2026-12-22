"""Layout-independent text extraction from PDF, DOCX, TXT, MD, and JSON files."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Dict


def _clean_extracted_text(text: str) -> str:
    text = text.replace("\x00", " ").replace("\u00a0", " ")
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def extract_text_from_pdf(pdf_path: str | Path) -> str:
    """Extract text from PDF using PyMuPDF reading-order block sorting."""
    import pymupdf

    pdf_path = Path(pdf_path)
    if not pdf_path.exists():
        raise FileNotFoundError(f"PDF not found: {pdf_path}")

    pages_text = []
    with pymupdf.open(pdf_path) as doc:
        for page in doc:
            txt = page.get_text("text", sort=True)
            if txt and txt.strip():
                pages_text.append(txt.strip())

    cleaned = _clean_extracted_text("\n\n".join(pages_text))
    if not cleaned:
        raise ValueError(f"No extractable text found in PDF: {pdf_path}")
    return cleaned


def extract_text_from_docx(docx_path: str | Path) -> str:
    """Extract text from DOCX paragraphs and tables."""
    import docx

    docx_path = Path(docx_path)
    if not docx_path.exists():
        raise FileNotFoundError(f"DOCX not found: {docx_path}")

    document = docx.Document(str(docx_path))
    parts = [p.text.strip() for p in document.paragraphs if p.text and p.text.strip()]
    for tbl in document.tables:
        for row in tbl.rows:
            row_txt = " | ".join(c.text.strip() for c in row.cells if c.text and c.text.strip())
            if row_txt:
                parts.append(row_txt)
    return _clean_extracted_text("\n".join(parts))


def extract_text_from_file(file_path: str | Path) -> Dict[str, str]:
    """Load raw text from PDF, DOCX, TXT, MD, or JSON."""
    path = Path(file_path)
    if not path.exists():
        raise FileNotFoundError(f"File not found: {path}")
    suffix = path.suffix.lower()

    if suffix == ".pdf":
        return {"filename": path.name, "text": extract_text_from_pdf(path), "source_type": "pdf"}

    if suffix == ".docx":
        return {"filename": path.name, "text": extract_text_from_docx(path), "source_type": "docx"}

    if suffix == ".json":
        payload = json.loads(path.read_text(encoding="utf-8", errors="replace"))
        if isinstance(payload, dict):
            if isinstance(payload.get("text"), str) and payload["text"].strip():
                text = payload["text"]
            elif isinstance(payload.get("lines"), list):
                text = "\n".join(str(x) for x in payload["lines"])
            else:
                text = json.dumps(payload)
            return {
                "filename": payload.get("rel_path", path.name),
                "text": _clean_extracted_text(text),
                "source_type": "json",
            }
        raise ValueError(f"Unsupported JSON structure in {path}")

    text = path.read_text(encoding="utf-8", errors="replace")
    return {"filename": path.name, "text": _clean_extracted_text(text), "source_type": "text"}
