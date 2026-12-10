"""Pipeline CLI: PDF (or extracted .txt) -> out/results.json for the review UI and evaluation.

python -m boq.run data/file.pdf --out out/results.json            # baseline + LLM
python -m boq.run data/file.pdf --no-llm                          # baseline only (no API key needed)
"""
from __future__ import annotations

import argparse
import json
from collections import Counter
from pathlib import Path
from typing import Callable, Optional

from .baseline import parse_text
from .clean import clean_pages
from .compare import review
from .llm import extract, gemini_call
from .pdf_text import read_pages
from .segment import segment


def run_pipeline(text: str, call: Optional[Callable[[str], str]] = None, batch_size: int = 8) -> dict:
    segments = segment(text)
    baseline = parse_text(text)
    llm = extract(segments, call, batch_size) if call else None
    sources: dict[str, str] = {}
    for seg in segments:
        sources.setdefault(seg.position, seg.text)  # first occurrence wins for duplicated positions
    rows = review(baseline, llm, sources)
    flag_counts = Counter(f for r in rows for f in r.flags)
    return {
        "stats": {
            "positions": len(rows),
            "needs_review": sum(r.needs_review for r in rows),
            "with_llm": llm is not None,
            "flags": dict(flag_counts),
        },
        "rows": [r.model_dump() for r in rows],
    }


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("input", help="PDF file, or a .txt file with already extracted text")
    ap.add_argument("--out", default="out/results.json")
    ap.add_argument("--no-llm", action="store_true")
    ap.add_argument("--batch-size", type=int, default=8)
    ap.add_argument("--model", default=None)
    args = ap.parse_args()

    path = Path(args.input)
    if path.suffix.lower() == ".pdf":
        text = clean_pages(read_pages(str(path)))
    else:
        text = path.read_text(encoding="utf-8")
    call = None if args.no_llm else gemini_call(args.model)
    result = {"source": path.name, **run_pipeline(text, call, args.batch_size)}

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    s = result["stats"]
    print(f"{s['positions']} positions, {s['needs_review']} need review -> {out}")
    for flag, n in sorted(s["flags"].items(), key=lambda kv: -kv[1]):
        print(f"  {flag}: {n}")


if __name__ == "__main__":
    main()