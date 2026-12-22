"""Deterministic regex extractors for contact info, links, and explicit YOE."""

from __future__ import annotations

import re
from typing import Dict, List


_EMAIL_RE = re.compile(
    r"\b[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}\b"
)
_INDEED_PROFILE_RE = re.compile(
    r"(?:https?://)?(?:www\.)?indeed\.com/r/[A-Za-z0-9\-]+/[A-Za-z0-9]+",
    re.IGNORECASE,
)
_PHONE_RE = re.compile(
    r"(?<!\w)(?:\+?\d{1,3}[\s\-.]?)?(?:\(?\d{3,4}\)?[\s\-.]?)\d{3,4}[\s\-.]?\d{3,4}(?!\w)"
)
_LINK_RE = re.compile(
    r"(?:https?://)?(?:www\.)?(?:"
    r"linkedin\.com/in/[A-Za-z0-9_\-]+/?|"
    r"github\.com/[A-Za-z0-9_\-]+(?:/[A-Za-z0-9_.\-]+)?/?|"
    r"gitlab\.com/[A-Za-z0-9_\-]+/?|"
    r"kaggle\.com/[A-Za-z0-9_\-]+/?|"
    r"portfolio\.[A-Za-z0-9.\-]+|"
    r"[A-Za-z0-9\-]+\.(?:github\.io|vercel\.app|netlify\.app)(?:/[^\s,)]*)?"
    r")",
    re.IGNORECASE,
)
_YOE_EXPLICIT_RE = re.compile(
    r"\b(\d{1,2}(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\s*(?:of\s+)?(?:total\s+)?(?:it\s+|work\s+|industry\s+|relevant\s+)?(?:experience|exp)?\b",
    re.IGNORECASE,
)
_DATE_RANGE_RE = re.compile(
    r"\b(?:(\d{1,2})/((?:19|20)\d{2})|(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+((?:19|20)\d{2}))"
    r"\s*(?:-|–|—|to)\s*"
    r"(?:(present|current|till\s+date|now)|(\d{1,2})/((?:19|20)\d{2})|(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+((?:19|20)\d{2}))\b",
    re.IGNORECASE,
)

_MONTH_MAP = {
    "jan": 1, "january": 1,
    "feb": 2, "february": 2,
    "mar": 3, "march": 3,
    "apr": 4, "april": 4,
    "may": 5,
    "jun": 6, "june": 6,
    "jul": 7, "july": 7,
    "aug": 8, "august": 8,
    "sep": 9, "september": 9,
    "oct": 10, "october": 10,
    "nov": 11, "november": 11,
    "dec": 12, "december": 12,
}


def extract_emails(text: str) -> List[str]:
    found = _EMAIL_RE.findall(text)
    found.extend(_INDEED_PROFILE_RE.findall(text))
    return list(dict.fromkeys(e.strip() for e in found if e.strip()))


def extract_phones(text: str) -> List[str]:
    phones: List[str] = []
    for m in _PHONE_RE.finditer(text):
        raw = m.group().strip()
        digits = re.sub(r"\D", "", raw)
        # Filter out date ranges / years / short numbers
        if 10 <= len(digits) <= 15:
            phones.append(raw)
    return list(dict.fromkeys(phones))


def extract_links(text: str) -> List[str]:
    links = [m.group().strip().rstrip(".,;)") for m in _LINK_RE.finditer(text)]
    return list(dict.fromkeys(links))


def estimate_years_of_experience(text: str, current_year: int = 2026, current_month: int = 12) -> Dict[str, object]:
    """Extract explicit YOE statements and compute duration from date ranges without layout assumptions."""
    explicit_vals: List[float] = []
    explicit_raw: List[str] = []
    for m in _YOE_EXPLICIT_RE.finditer(text):
        val = float(m.group(1))
        if 0.0 <= val <= 45.0:
            explicit_vals.append(val)
            explicit_raw.append(m.group(0).strip())

    # Compute merged month intervals from date ranges (e.g. 09/2012 - 05/2019)
    intervals = []
    for m in _DATE_RANGE_RE.finditer(text):
        if m.group(1) and m.group(2):
            sm, sy = int(m.group(1)), int(m.group(2))
        elif m.group(3) and m.group(4):
            sm, sy = _MONTH_MAP[m.group(3).lower()], int(m.group(4))
        else:
            continue

        if not (1 <= sm <= 12):
            continue

        if m.group(5):
            em, ey = current_month, current_year
        elif m.group(6) and m.group(7):
            em, ey = int(m.group(6)), int(m.group(7))
        elif m.group(8) and m.group(9):
            em, ey = _MONTH_MAP[m.group(8).lower()], int(m.group(9))
        else:
            continue

        if not (1 <= em <= 12):
            continue

        s_abs = sy * 12 + (sm - 1)
        e_abs = ey * 12 + (em - 1)
        if 0 < (e_abs - s_abs) <= 45 * 12:
            intervals.append((s_abs, e_abs))

    merged_months = 0
    if intervals:
        intervals.sort()
        cur_s, cur_e = intervals[0]
        for s_abs, e_abs in intervals[1:]:
            if s_abs <= cur_e:
                cur_e = max(cur_e, e_abs)
            else:
                merged_months += cur_e - cur_s + 1
                cur_s, cur_e = s_abs, e_abs
        merged_months += cur_e - cur_s + 1

    date_range_years = round(merged_months / 12.0, 1) if merged_months > 0 else None
    best_years = max(explicit_vals) if explicit_vals else date_range_years
    if explicit_vals and date_range_years:
        best_years = max(max(explicit_vals), date_range_years)

    return {
        "years": best_years,
        "explicit_mentions": list(dict.fromkeys(explicit_raw)),
        "date_range_years": date_range_years,
    }


def extract_contact_and_meta(text: str) -> Dict[str, object]:
    return {
        "emails": extract_emails(text),
        "phones": extract_phones(text),
        "links": extract_links(text),
        "experience_estimate": estimate_years_of_experience(text),
    }
