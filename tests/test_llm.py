import json

from boq.llm import LLMUnavailable, build_prompt, compact, extract, parse_response
from boq.segment import Segment

SEGS = [
    Segment("01.01.0010", "01.01. A", "Beton liefern MLV-X_1 Text.\n120,5 m3 ......... ........."),
    Segment("01.01.0020", "01.01. A", "Schalung MLV-X_2 Text.\n1 psch ......... ........."),
]


def fake_call(prompt):
    assert "###POSITION 01.01.0010" in prompt
    return json.dumps([
        {"position": "01.01.0010", "kurztext": "Beton liefern", "menge": 120.5, "einheit": "m³"},
        {"position": "01.01.0020", "kurztext": "Schalung", "menge": 1, "einheit": "psch"},
        {"position": "garbage", "kurztext": "x", "menge": None, "einheit": None},  # invalid -> dropped
    ])


def test_extract_validates_and_normalizes():
    items = extract(SEGS, fake_call)
    assert [(i.position, i.menge, i.einheit, i.source) for i in items] == [
        ("01.01.0010", 120.5, "m3", "llm"),
        ("01.01.0020", 1.0, "psch", "llm"),
    ]
    assert items[0].section == "01.01. A"


def test_bad_json_batch_is_skipped_not_fatal():
    assert extract(SEGS, lambda p: "not json") == []


def test_parse_response_accepts_wrapped_object():
    assert len(parse_response('{"items": [{"position": "01.01.0010"}]}')) == 1


def test_compact_keeps_quantity_line_of_long_text():
    long = "x " * 5000 + "120,5 m3 ........."
    out = compact(long)
    assert len(out) < 2700 and out.endswith("120,5 m3 .........")


def test_prompt_contains_all_positions():
    p = build_prompt(SEGS)
    assert "###POSITION 01.01.0010" in p and "###POSITION 01.01.0020" in p



def test_unavailable_batch_is_skipped_not_fatal():
    def flaky(prompt):
        raise LLMUnavailable("503")

    assert extract(SEGS, flaky) == []