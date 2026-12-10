"""Cross-check baseline vs LLM and flag rows a human should look at."""
from __future__ import annotations

from collections import Counter
from typing import Optional

from .schema import ALLOWED_UNITS, BoQItem, ReviewRow


def _same(a: Optional[float], b: Optional[float]) -> bool:
    if a is None or b is None:
        return a is b
    return abs(a - b) < 1e-9


def review(
    baseline: list[BoQItem],
    llm: Optional[list[BoQItem]] = None,
    sources: Optional[dict[str, str]] = None,
) -> list[ReviewRow]:
    """One row per source position. Final values come from the LLM when available, else the baseline.

    `sources` maps position -> original text, so a reviewer can check a value against the document.
    """
    sources = sources or {}
    llm_by_pos = {i.position: i for i in (llm or [])}
    dupes = {p for p, c in Counter(i.position for i in baseline).items() if c > 1}
    seen: set[str] = set()
    rows: list[ReviewRow] = []
    for b in baseline:
        if b.position in seen:
            continue
        seen.add(b.position)
        l = llm_by_pos.get(b.position)
        final = l or b
        flags: list[str] = []
        if b.position in dupes:
            flags.append("duplicate_position")
        if llm is not None:
            if l is None:
                flags.append("llm_missing")
            else:
                if not _same(b.menge, l.menge):
                    flags.append("menge_mismatch")
                if b.einheit != l.einheit:
                    flags.append("einheit_mismatch")
        if final.menge is None:
            flags.append("no_quantity")
        if final.einheit is not None and final.einheit not in ALLOWED_UNITS:
            flags.append("unit_not_allowed")
        rows.append(ReviewRow(
            position=b.position, section=b.section, kurztext=final.kurztext or b.kurztext,
            menge=final.menge, einheit=final.einheit, flags=flags,
            needs_review=bool(flags), source_text=sources.get(b.position, ""), baseline=b, llm=l,
        ))
    # positions the LLM returned that do not exist in the source text = likely hallucinations
    for pos, l in llm_by_pos.items():
        if pos not in seen:
            rows.append(ReviewRow(
                position=pos, section=l.section, kurztext=l.kurztext, menge=l.menge, einheit=l.einheit,
                flags=["llm_unknown_position"], needs_review=True, llm=l,
            ))
    return rows