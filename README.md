# boq-extractor

Turns German construction bills of quantities (**Leistungsverzeichnis, LV / BoQ**) from PDF into structured rows,
cross-checks a rule-based parser against an LLM, flags only the suspicious rows for a human, and measures accuracy.

```
PDF ──> clean text ──> one segment per position ──┬─> regex baseline ──┐
        (headers/footers removed)                 └─> Gemini (JSON) ───┴─> cross-check ──> review UI ──> CSV/JSON
                                                                          flags: menge/einheit mismatch,
                                                                          missing, unknown position, bad unit …
```

## Why this design

- **Baseline first.** A regex parser is fast, free and deterministic on well-formed LVs. The LLM has to beat it, and
  where the two disagree the row is flagged. Disagreement is a cheap signal that a human should look.
- **Structured output + validation.** Gemini returns JSON against a schema; every value is validated again with Pydantic
  (position format, unit whitelist, German number parsing) before it is trusted.
- **Human in the loop.** The UI shows only flagged rows by default. Evaluation reports how many wrong rows the flags
  actually catch (_catch rate_) and how much work is left for the human (_share of rows flagged_).

## Quickstart

```bash
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                   # add GEMINI_API_KEY and GEMINI_MODEL
python -m boq.llm --list-models                        # pick a current Flash model id for GEMINI_MODEL

# put LV PDFs into data/ (not committed, see "Data")
python -m boq.run data/Muster-LV-Erdbau-data.PDF --no-llm --out out/results.json   # baseline only
python -m boq.run data/Muster-LV-Erdbau-data.PDF --out ui/public/results.json      # baseline + LLM

cd ui && npm install && npm run dev                    # review UI on http://localhost:3000
```

Tests: `pytest`

## Evaluation

```bash
python -m boq.evaluate template out/results.json eval/gold/erdbau.csv --n 30   # blank sheet, label from the PDF
python -m boq.evaluate score    out/results.json eval/gold/erdbau.csv
```

Results (fill in from your own run):

| system   | rows | menge | einheit | both |
| -------- | ---- | ----- | ------- | ---- |
| regex    |      |       |         |      |
| LLM      |      |       |         |      |
| combined |      |       |         |      |

Catch rate of review flags: _%_ · rows flagged for review: _%_

## Limitations

- The public DB _Muster-LV_ files contain **placeholder quantities** (`1,000` / `0,000`), so quantity accuracy on them
  says little; unit, position and title extraction are meaningful. Evaluate quantities on a real tender document.
- Built for text-based PDFs in the DB/GAEB print layout. Scanned PDFs need OCR; other layouts need a new segmenter.
- Chapter-level notes (`TLK-Nr.: 01.14.`) are intentionally not treated as positions.

## Data

LV PDFs are not part of this repository. The Muster-LVs are published by Deutsche Bahn InfraGO
(<https://www.deutschebahn.com/de/geschaefte/infrastruktur/muster-lvs-6892086>); check their terms before sharing them.
Put them in `data/` (git-ignored).
