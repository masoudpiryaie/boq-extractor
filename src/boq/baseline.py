"""Baseline parser, now returning validated BoQItem objects."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from .pdf_text import read_pages
from .clean import clean_pages
from .schema import BoQItem, parse_german_number

# "01.06.0020. TLK-Name: ..." starts every position (number and marker may be on separate lines)
START = re.compile(r"(?<![\w.])(\d{2}(?:\.\d{2})+\.\d{3,4})\.?\s+TLK-Name:")
TLK_HEAD = re.compile(r"^.{0,200}?TLK-Nr\.:\s*\d{2}(?:\.\d{2})+\.\d{3,4}\.?", re.S)
# last line of a position: "120,5 m3 ......... ........."
QTY = re.compile(r"([\d.]*\d,\d+|\d+)\s+(\S+)\s+\.{5,}")
MLV_ID = re.compile(r"\bMLV-[A-Za-z]+_\d+\b")


def split_positions(text: str) -> list[tuple[str, str]]:
    starts = list(START.finditer(text))
    out = []
    for i, m in enumerate(starts):
        end = starts[i + 1].start() if i + 1 < len(starts) else len(text)
        out.append((m.group(1), text[m.end():end]))
    return out


def parse_position(position: str, body: str) -> BoQItem:
    body = re.sub(r"\s+", " ", TLK_HEAD.sub("", body, count=1)).strip()
    menge = einheit = None
    qty = list(QTY.finditer(body))
    if qty:
        last = qty[-1]
        menge, einheit = parse_german_number(last.group(1)), last.group(2)
        body = body[: last.start()].strip()
    m = MLV_ID.search(body)
    kurztext = body[: m.start()].strip() if m else body[:100].strip()
    return BoQItem(position=position, kurztext=kurztext[:200], menge=menge, einheit=einheit)


def parse_text(text: str) -> list[BoQItem]:
    items = []
    for position, body in split_positions(text):
        try:
            items.append(parse_position(position, body))
        except ValueError as exc:  # pydantic ValidationError subclasses ValueError
            print(f"skip {position}: {exc}", file=sys.stderr)
    return items


if __name__ == "__main__":
    # python -m boq.baseline data/file.pdf out/baseline.json
    items = parse_text(clean_pages(read_pages(sys.argv[1])))
    print(f"{len(items)} positions, {sum(i.menge is not None for i in items)} with quantity")
    if len(sys.argv) > 2:
        data = [i.model_dump() for i in items]
        Path(sys.argv[2]).write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")