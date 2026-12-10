"""Remove page furniture (headers/footers/table headers) before segmentation."""
from __future__ import annotations

import re
from collections import Counter

from .schema import ALLOWED_UNITS, UNIT_ALIASES

QTY_LINE = re.compile(r"^\s*[\d.]*\d,\d+\s+\S+\s+\.{3,}")
POS_LINE = re.compile(r"^\s*\d{2}(?:\.\d{2})+\.\d{3,4}\.")
SUM_LINE = re.compile(r"^\s*Summe\b")


def _norm(line: str) -> str:
    return re.sub(r"\d+", "#", line.strip())


_UNIT_FORMS = {_norm(u).lower() for u in ALLOWED_UNITS | set(UNIT_ALIASES)}


def _is_protected(line: str) -> bool:
    """Lines that carry data and must never be treated as furniture."""
    n = _norm(line)
    return bool(
        QTY_LINE.match(line)
        or POS_LINE.match(line)
        or re.fullmatch(r"[#.,\s]*", n)  # pure numbers / dot leaders
        or n.lower() in _UNIT_FORMS
    )


def remove_page_furniture(pages: list[str], top: int = 8, bottom: int = 4, min_share: float = 0.5) -> list[list[str]]:
    """Drop lines that repeat in the top/bottom zone of at least `min_share` of all pages."""
    split = [[ln for ln in p.splitlines() if ln.strip()] for p in pages]
    counts: Counter[str] = Counter()
    for lines in split:
        zone = {_norm(ln) for ln in lines[:top] + lines[-bottom:] if not _is_protected(ln)}
        counts.update(zone)
    limit = max(2, int(len(pages) * min_share))
    furniture = {k for k, c in counts.items() if c >= limit}
    return [
        [ln for ln in lines if _is_protected(ln) or _norm(ln) not in furniture]
        for lines in split
    ]


def clean_pages(pages: list[str]) -> str:
    kept = remove_page_furniture(pages)
    lines = [ln.rstrip() for page in kept for ln in page if not SUM_LINE.match(ln)]
    return "\n".join(lines)