"""Rule-based (no AI) parser: the baseline the LLM is compared against."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from .clean import clean_pages
from .pdf_text import read_pages
from .schema import BoQItem, parse_german_number
from .segment import Segment, segment

TLK_HEAD = re.compile(r"^.{0,200}?TLK-Nr\.:\s*\d{2}(?:\.\d{2})+\.\d{3,4}\.?", re.S)
# last line of a position: "120,5 m3 ......... ........."
QTY = re.compile(r"([\d.]*\d,\d+|\d+)\s+(\S+)\s+\.{5,}")
MLV_ID = re.compile(r"\bMLV-\s*[A-Za-z]+_\d+\b")


def parse_segment(seg: Segment) -> BoQItem:
    body = re.sub(r"\s+", " ", TLK_HEAD.sub("", seg.text, count=1)).strip()
    menge, unit = None, None
    qty = list(QTY.finditer(body))
    if qty:
        last = qty[-1]
        menge, unit = parse_german_number(last.group(1)), last.group(2)
        body = body[: last.start()].strip()
    m = MLV_ID.search(body)
    kurztext = body[: m.start()].strip() if m else body[:100].strip()
    return BoQItem(
        position=seg.position, kurztext=kurztext[:200], menge=menge,
        einheit=unit, section=seg.section, source="baseline",
    )


def parse_text(text: str) -> list[BoQItem]:
    items = []
    for seg in segment(text):
        try:
            items.append(parse_segment(seg))
        except ValueError as exc:  # pydantic ValidationError subclasses ValueError
            print(f"skip {seg.position}: {exc}", file=sys.stderr)
    return items


if __name__ == "__main__":
    # python -m boq.baseline data/file.pdf out/baseline.json
    items = parse_text(clean_pages(read_pages(sys.argv[1])))
    print(f"{len(items)} positions, {sum(i.menge is not None for i in items)} with quantity")
    if len(sys.argv) > 2:
        data = [i.model_dump() for i in items]
        Path(sys.argv[2]).write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")