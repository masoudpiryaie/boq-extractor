"""HTTP API for the review UI: upload a PDF, get the same JSON that `python -m boq.run` writes.

    uvicorn boq.api:app --port 8000
"""
from __future__ import annotations

import os
import tempfile
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .clean import clean_pages
from .llm import gemini_call
from .pdf_text import read_pages
from .run import run_pipeline

MAX_MB = 10  # LV PDFs are a few MB; keep the demo server small
MAX_BYTES = MAX_MB * 1024 * 1024

load_dotenv()
app = FastAPI(title="BoQ extractor")
app.add_middleware(
    CORSMiddleware,
    # the review UI runs on localhost (any port); add other origins via BOQ_CORS_ORIGINS=a,b
    allow_origins=[o for o in os.environ.get("BOQ_CORS_ORIGINS", "").split(",") if o],
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_methods=["*"],
    allow_headers=["*"],
)


def llm_configured() -> bool:
    """Gemini is OFF unless the server owner opts in with BOQ_ENABLE_LLM=1 (and has a key and model)."""
    return (
        os.environ.get("BOQ_ENABLE_LLM") == "1"
        and bool(os.environ.get("GEMINI_API_KEY"))
        and bool(os.environ.get("GEMINI_MODEL"))
    )


@app.get("/health")
def health() -> dict:
    return {"ok": True, "llm_available": llm_configured()}


@app.post("/extract")
def extract_pdf(
    file: UploadFile = File(...),
    use_llm: bool = Form(False),
    batch_size: int = Form(20),
    model: Optional[str] = Form(None),
) -> dict:
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, f"File is larger than {MAX_MB} MB.")
    if not data.startswith(b"%PDF"):
        raise HTTPException(400, "This is not a PDF file.")

    call = None
    if use_llm:
        if not llm_configured():
            raise HTTPException(400, "The LLM is switched off on this server. Set BOQ_ENABLE_LLM=1, GEMINI_API_KEY and GEMINI_MODEL to enable it.")
        call = gemini_call(model or None)

    with tempfile.TemporaryDirectory() as tmp:  # the uploaded file is deleted when this block ends
        path = Path(tmp) / "upload.pdf"
        path.write_bytes(data)
        try:
            pages = read_pages(str(path))
        except Exception as exc:  # corrupt / encrypted PDF
            raise HTTPException(422, f"Could not read the PDF: {exc}") from exc

    result = run_pipeline(clean_pages(pages), call, max(1, batch_size))
    if not result["rows"]:
        raise HTTPException(
            422,
            "No positions found. The file is probably scanned (no text layer) or not in the DB Muster-LV layout.",
        )
    return {"source": Path(file.filename or "upload.pdf").name, **result}