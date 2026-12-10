"""Split cleaned LV text into one segment per position and track the current section."""
from __future__ import annotations

import re
from dataclasses import dataclass

# DB format: "01.06.0020. TLK-Name: ..." (the number and the marker may be on separate lines)
START = re.compile(r"(?<![\w.])(\d{2}(?:\.\d{2})+\.\d{3,4})\.?\s+TLK-Name:")
# Any TLK marker; chapter-level notes ("TLK-Nr.: 01.14.") are not positions and end the previous one.
ANY_TLK = re.compile(r"TLK-Name:")
# Section heading, e.g. "01.07. Einschnitt" (number and title may be split over two lines)
HEADING = re.compile(r"^(\d{2}\.\d{2}\.)(?!\d)[ \t]*\n?[ \t]*([^\n.]{3,90}?)[ \t]*$", re.M)


@dataclass
class Segment:
    position: str
    section: str
    text: str


def _last_heading(chunk: str) -> str:
    found = HEADING.findall(chunk)
    if not found:
        return ""
    number, title = found[-1]
    return f"{number} {title.strip()}"


def segment(text: str) -> list[Segment]:
    starts = list(START.finditer(text))
    if not starts:
        return []
    start_marks = {m.end() - len("TLK-Name:") for m in starts}
    foreign = [m.start() for m in ANY_TLK.finditer(text) if m.start() not in start_marks]
    section = _last_heading(text[: starts[0].start()])
    segments: list[Segment] = []
    for i, m in enumerate(starts):
        end = starts[i + 1].start() if i + 1 < len(starts) else len(text)
        cut = next((f for f in foreign if m.end() <= f < end), end)
        body = text[m.end():cut]
        # search the uncut chunk: the heading may come after a chapter note
        next_section = _last_heading(text[m.end():end])
        body = HEADING.sub("", body).strip()
        segments.append(Segment(position=m.group(1), section=section, text=body))
        if next_section:
            section = next_section
    return segments