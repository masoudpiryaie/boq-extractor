import csv

from boq.evaluate import load_gold, make_template, score


def row(pos, menge, einheit, flagged=False, llm=None):
    return {"position": pos, "kurztext": "t", "menge": menge, "einheit": einheit, "needs_review": flagged,
            "baseline": {"menge": menge, "einheit": einheit}, "llm": llm}


def write_gold(tmp_path, lines):
    p = tmp_path / "gold.csv"
    p.write_text("position,kurztext,menge,einheit\n" + "\n".join(lines) + "\n", encoding="utf-8")
    return str(p)


def test_load_gold_handles_comma_dash_and_blank(tmp_path):
    g = load_gold(write_gold(tmp_path, ['01.01.0010,a,"120,5",m³', "01.01.0020,b,-,-", "01.01.0030,c,,"]))
    assert g == {"01.01.0010": (120.5, "m3"), "01.01.0020": (None, None)}


def test_score_accuracy_and_catch_rate():
    rows = [row("1.1", 5, "m3"), row("1.2", 9, "m2", flagged=True), row("1.3", 1, "St")]
    gold = {"1.1": (5.0, "m3"), "1.2": (7.0, "m2"), "1.3": (2.0, "St")}  # 1.2 and 1.3 wrong
    rep = score(rows, gold)
    assert rep["systems"]["final"]["both"] == 1 / 3
    assert rep["systems"]["final"]["einheit"] == 1.0
    assert rep["review"]["final_wrong"] == 2 and rep["review"]["wrong_and_flagged"] == 1
    assert rep["review"]["catch_rate"] == 0.5
    assert "llm" not in rep["systems"]  # no llm values present


def test_template_is_blank_and_deterministic(tmp_path):
    rows = [row(f"1.{i}", i, "m") for i in range(1, 11)]
    a, b = tmp_path / "a.csv", tmp_path / "b.csv"
    make_template(rows, str(a), 4, seed=1); make_template(rows, str(b), 4, seed=1)
    assert a.read_text() == b.read_text()
    data = list(csv.DictReader(a.open()))
    assert len(data) == 4 and all(r["menge"] == "" and r["einheit"] == "" for r in data)