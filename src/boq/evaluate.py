"""Measure extraction accuracy against hand-labelled gold rows.

python -m boq.evaluate template out/results.json eval/gold/erdbau.csv --n 30   # blank sheet to label by hand
python -m boq.evaluate score    out/results.json eval/gold/erdbau.csv          # accuracy table

Gold CSV columns: position,kurztext,menge,einheit
  - fill menge/einheit from the ORIGINAL PDF (German decimal comma is fine: 120,5)
  - write '-' for "this position has no quantity/unit"; leave blank to skip a row
"""
from __future__ import annotations

import argparse
import csv
import json
import random
from typing import Optional

from .schema import normalize_unit, parse_german_number

SYSTEMS = ("baseline", "llm", "final")


def _same(a: Optional[float], b: Optional[float]) -> bool:
    if a is None or b is None:
        return a is b
    return abs(a - b) < 1e-9


def load_gold(path: str) -> dict[str, tuple[Optional[float], Optional[str]]]:
    gold = {}
    with open(path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            m, u = (row.get("menge") or "").strip(), (row.get("einheit") or "").strip()
            if not m and not u:
                continue  # unlabeled
            gold[row["position"].strip()] = (
                None if m == "-" else parse_german_number(m),
                None if u == "-" else normalize_unit(u),
            )
    return gold


def _values(row: dict, system: str) -> Optional[tuple[Optional[float], Optional[str]]]:
    src = row if system == "final" else row.get(system)
    if src is None:
        return None
    return src.get("menge"), src.get("einheit")


def score(rows: list[dict], gold: dict) -> dict:
    by_pos = {r["position"]: r for r in rows}
    found = [p for p in gold if p in by_pos]
    out: dict = {"gold_rows": len(gold), "found_in_results": len(found), "systems": {}}
    for system in SYSTEMS:
        n = m_ok = u_ok = both = 0
        for p in found:
            vals = _values(by_pos[p], system)
            if vals is None:
                continue
            n += 1
            gm, gu = gold[p]
            mo, uo = _same(vals[0], gm), vals[1] == gu
            m_ok += mo
            u_ok += uo
            both += mo and uo
        if n:
            out["systems"][system] = {"n": n, "menge": m_ok / n, "einheit": u_ok / n, "both": both / n}
    wrong = [p for p in found if _values(by_pos[p], "final") != gold[p]]
    caught = [p for p in wrong if by_pos[p]["needs_review"]]
    out["review"] = {
        "final_wrong": len(wrong),
        "wrong_and_flagged": len(caught),
        "catch_rate": (len(caught) / len(wrong)) if wrong else None,
        "flagged_share_of_all_rows": sum(r["needs_review"] for r in rows) / len(rows) if rows else 0,
    }
    return out


def make_template(rows: list[dict], path: str, n: int, seed: int) -> None:
    pick = random.Random(seed).sample(rows, min(n, len(rows)))
    pick.sort(key=lambda r: r["position"])
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["position", "kurztext", "menge", "einheit"])
        for r in pick:
            w.writerow([r["position"], r["kurztext"][:80], "", ""])


def _print(report: dict) -> None:
    print(f"gold rows: {report['gold_rows']}  (found in results: {report['found_in_results']})")
    print(f"{'system':<10}{'n':>4}{'menge':>9}{'einheit':>9}{'both':>9}")
    for s, v in report["systems"].items():
        print(f"{s:<10}{v['n']:>4}{v['menge']:>9.0%}{v['einheit']:>9.0%}{v['both']:>9.0%}")
    r = report["review"]
    cr = "n/a (no errors)" if r["catch_rate"] is None else f"{r['catch_rate']:.0%}"
    print(f"final wrong: {r['final_wrong']}, of which flagged for review: {r['wrong_and_flagged']} (catch rate {cr})")
    print(f"human workload: {r['flagged_share_of_all_rows']:.0%} of all rows flagged")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    t = sub.add_parser("template")
    t.add_argument("results"); t.add_argument("out")
    t.add_argument("--n", type=int, default=30); t.add_argument("--seed", type=int, default=1)
    s = sub.add_parser("score")
    s.add_argument("results"); s.add_argument("gold")
    args = ap.parse_args()
    rows = json.load(open(args.results, encoding="utf-8"))["rows"]
    if args.cmd == "template":
        make_template(rows, args.out, args.n, args.seed)
        print(f"wrote {args.out}: fill menge/einheit from the PDF, '-' = none")
    else:
        _print(score(rows, load_gold(args.gold)))


if __name__ == "__main__":
    main()