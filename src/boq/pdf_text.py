"""Read a text-based PDF into a list of page strings (no OCR needed for DB Muster-LVs)."""
from __future__ import annotations

import sys
from pathlib import Path

import pymupdf


def read_pages(path: str) -> list[str]:
    data = Path(path).read_bytes()
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        return [page.get_text("text") for page in doc]lambda

if __name__ == "__main__":
    # Debug helper: python -m boq.pdf_text data/file.pdf out/raw.txt
    text = "\n\n=====PAGE BREAK=====\n\n".join(read_pages(sys.argv[1]))
    if len(sys.argv) > 2:
        Path(sys.argv[2]).write_text(text, encoding="utf-8")
    else:
        print(text)