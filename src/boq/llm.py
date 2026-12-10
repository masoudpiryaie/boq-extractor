"""LLM extraction with Gemini structured output.

The model call is injected (`call: Callable[[str], str]`), so everything except
`gemini_call` is unit-testable without network access or an API key.
"""
from __future__ import annotations

import json
import os
import sys
from typing import Callable, Optional

from pydantic import BaseModel, ValidationError

from .schema import BoQItem
from .segment import Segment

PROMPT = """You extract line items from a German construction bill of quantities (Leistungsverzeichnis).
Each item below is introduced by a marker line made of three hash signs, the word POSITION and the item's number.
For EVERY item return exactly one object:
- position: the position number exactly as given in that marker line
- kurztext: the short title of the item (max 100 characters, German, copied from the text)
- menge: the quantity as a number (German decimal comma -> dot), or null if the item has no quantity
- einheit: the unit of measure exactly as written (m, m2, m3, t, St, psch, h, ...), or null
Rules: never invent values. Quantity and unit are normally in the last line of the item, before the dotted price
placeholders. If a quantity or unit is not in the text, use null.

{items}
"""

MAX_BODY = 2500
TAIL = 300


class LLMItem(BaseModel):
    position: str
    kurztext: str = ""
    menge: Optional[float] = None
    einheit: Optional[str] = None


def compact(text: str) -> str:
    """Keep the start (title) and the end (quantity line) of long item texts to save tokens."""
    text = " ".join(text.split())
    if len(text) <= MAX_BODY:
        return text
    return text[: MAX_BODY - TAIL] + " [...] " + text[-TAIL:]


def build_prompt(segments: list[Segment]) -> str:
    items = "\n\n".join(f"###POSITION {s.position}\n{compact(s.text)}" for s in segments)
    return PROMPT.format(items=items)


def parse_response(raw: str) -> list[LLMItem]:
    data = json.loads(raw)
    if isinstance(data, dict):  # tolerate {"items": [...]}
        data = data.get("items", [])
    out = []
    for obj in data:
        try:
            out.append(LLMItem.model_validate(obj))
        except ValidationError as exc:
            print(f"llm: dropped malformed object {obj!r}: {exc.errors()[0]['msg']}", file=sys.stderr)
    return out


def extract(segments: list[Segment], call: Callable[[str], str], batch_size: int = 8) -> list[BoQItem]:
    """Run the model over all segments in batches; return validated items (source='llm')."""
    by_pos = {s.position: s for s in segments}
    results: list[BoQItem] = []
    for i in range(0, len(segments), batch_size):
        batch = segments[i : i + batch_size]
        try:
            parsed = parse_response(call(build_prompt(batch)))
        except (json.JSONDecodeError, ValueError) as exc:
            print(f"llm: batch {i // batch_size} failed: {exc}", file=sys.stderr)
            continue
        for it in parsed:
            seg = by_pos.get(it.position.strip().rstrip("."))
            try:
                results.append(BoQItem(
                    position=it.position, kurztext=it.kurztext, menge=it.menge, einheit=it.einheit,
                    section=seg.section if seg else "", source="llm",
                ))
            except ValueError as exc:
                print(f"llm: invalid item {it.position!r}: {exc}", file=sys.stderr)
    return results


def gemini_call(model: Optional[str] = None) -> Callable[[str], str]:
    """Build a `call` function backed by the Gemini API (structured JSON output, temperature 0)."""
    from dotenv import load_dotenv
    from google import genai
    from google.genai import types

    load_dotenv()
    model = model or os.environ.get("GEMINI_MODEL")
    if not os.environ.get("GEMINI_API_KEY") or not model:
        raise SystemExit("Set GEMINI_API_KEY and GEMINI_MODEL in .env (see .env.example)")
    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
    config = types.GenerateContentConfig(
        response_mime_type="application/json", response_schema=list[LLMItem], temperature=0,
    )

    def call(prompt: str) -> str:
        return client.models.generate_content(model=model, contents=prompt, config=config).text

    return call


if __name__ == "__main__":
    if "--list-models" in sys.argv:
        from dotenv import load_dotenv
        from google import genai

        load_dotenv()
        with genai.Client(api_key=os.environ["GEMINI_API_KEY"]) as client:
            for m in client.models.list():
                print(m.name)