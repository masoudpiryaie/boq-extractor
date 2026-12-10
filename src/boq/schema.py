"""Data models and number/unit normalisation for BoQ line items."""
from __future__ import annotations

import re
from typing import Optional

from pydantic import BaseModel, field_validator

POSITION_RE = re.compile(r"\d{1,3}(?:\.\d{1,4})+")

UNIT_ALIASES = {
    "m²": "m2", "m³": "m3", "qm": "m2", "cbm": "m3", "lfm": "m",
    "stück": "St", "stk": "St", "st": "St", "pauschal": "psch", "to": "t",
}
ALLOWED_UNITS = {"m", "m2", "m3", "t", "kg", "St", "psch", "h", "l", "Mt", "Tag", "Wo", "km", "kWh", "Satz"}


def parse_german_number(raw: str) -> float:
    """'1.250,5' -> 1250.5, '120,5' -> 120.5, '1,000' -> 1.0, '1.250' -> 1250.0"""
    s = raw.strip().replace(" ", "")
    if "," in s:
        s = s.replace(".", "").replace(",", ".")
    elif re.fullmatch(r"\d{1,3}(\.\d{3})+", s):
        s = s.replace(".", "")
    return float(s)


def normalize_unit(unit: Optional[str]) -> Optional[str]:
    if unit is None:
        return None
    u = unit.strip().rstrip(".")
    if not u:
        return None
    return UNIT_ALIASES.get(u.lower(), u)


class BoQItem(BaseModel):
    position: str
    kurztext: str = ""
    menge: Optional[float] = None
    einheit: Optional[str] = None
    section: str = ""
    source: str = "baseline"  # "baseline" | "llm"

    @field_validator("position")
    @classmethod
    def _position(cls, v: str) -> str:
        v = v.strip().rstrip(".")
        if not POSITION_RE.fullmatch(v):
            raise ValueError(f"bad position number: {v!r}")
        return v

    @field_validator("einheit", mode="before")
    @classmethod
    def _unit(cls, v):
        return normalize_unit(v)
    
    

class ReviewRow(BaseModel):
    position: str
    section: str = ""
    kurztext: str = ""
    menge: Optional[float] = None
    einheit: Optional[str] = None
    flags: list[str] = []
    needs_review: bool = False
    source_text: str = ""
    baseline: Optional[BoQItem] = None
    llm: Optional[BoQItem] = None