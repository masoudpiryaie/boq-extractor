import json

from boq.compare import review
from boq.run import run_pipeline
from boq.schema import BoQItem

TEXT = """01.01. Beton
01.01.0010. TLK-Name: X, TLK-Nr.: 01.01.0010.
Beton liefern MLV-X_1 Text.
120,5 m3 ......... .........
01.01.0020. TLK-Name: X, TLK-Nr.: 01.01.0020.
Schalung MLV-X_2 Text.
3 qm ......... .........
01.01.0030. TLK-Name: X, TLK-Nr.: 01.01.0030.
Ohne Menge MLV-X_3 Text.
"""


def b(pos, m, u):
    return BoQItem(position=pos, menge=m, einheit=u)


def l(pos, m, u):
    return BoQItem(position=pos, menge=m, einheit=u, source="llm")


def test_agreement_no_flags():
    rows = review([b("01.01.0010", 1, "m3")], [l("01.01.0010", 1, "m3")])
    assert rows[0].flags == [] and not rows[0].needs_review


def test_mismatch_missing_unknown_and_bad_unit():
    base = [b("01.01.0010", 1, "m3"), b("01.01.0020", 2, "m2"), b("01.01.0030", 3, "furlong")]
    ai = [l("01.01.0010", 9, "m3"), l("01.01.0030", 3, "furlong"), l("09.09.0001", 1, "m")]
    r = {x.position: x for x in review(base, ai)}
    assert r["01.01.0010"].flags == ["menge_mismatch"]
    assert r["01.01.0020"].flags == ["llm_missing"]
    assert r["01.01.0030"].flags == ["unit_not_allowed"]
    assert r["09.09.0001"].flags == ["llm_unknown_position"]


def test_baseline_only_flags_missing_quantity():
    rows = review([b("01.01.0030", None, None)])
    assert rows[0].flags == ["no_quantity"] and rows[0].needs_review


def test_run_pipeline_without_and_with_llm():
    res = run_pipeline(TEXT)
    assert res["stats"]["positions"] == 3 and not res["stats"]["with_llm"]
    assert res["stats"]["needs_review"] == 1  # only the row without quantity

    def call(prompt):
        return json.dumps([
            {"position": "01.01.0010", "kurztext": "Beton liefern", "menge": 120.5, "einheit": "m3"},
            {"position": "01.01.0020", "kurztext": "Schalung", "menge": 30, "einheit": "m2"},  # wrong on purpose
            {"position": "01.01.0030", "kurztext": "Ohne Menge", "menge": None, "einheit": None},
        ])

    res = run_pipeline(TEXT, call)
    rows = {r["position"]: r for r in res["rows"]}
    assert rows["01.01.0010"]["flags"] == []
    assert rows["01.01.0020"]["flags"] == ["menge_mismatch"]
    assert res["stats"]["flags"]["menge_mismatch"] == 1

    

def test_rows_carry_their_source_text():
    res = run_pipeline(TEXT)
    rows = {r["position"]: r for r in res["rows"]}
    assert "120,5" in rows["01.01.0010"]["source_text"]
    assert all(r["source_text"] for r in res["rows"])


def test_review_without_sources_keeps_empty_source_text():
    rows = review([b("01.01.0010", 1, "m3")])
    assert rows[0].source_text == ""