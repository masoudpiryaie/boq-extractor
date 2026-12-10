# Structure of the Deutsche Bahn Muster-LV PDFs

Notes from reading the raw text (`python -m boq.pdf_text`). Re-check against your own dump before relying on them.

## A position

- Starts with its number and a marker: `01.06.0020. TLK-Name: DB Netz/100, TLK-Nr.: 01.06.0020.`
  (the number and the marker can sit on separate lines)
- Then a short title, an id like `MLV-ERD_01060020`, then a long description (Langtext).
- Ends with a quantity line: `1,000 m2 ......... .........` (quantity, unit, two dotted placeholders for unit price and total).
- Units seen: m3, m2, m, St, psch (lump sum), t, Mt, h.
- A position can be cut by a page break, so its text may contain page headers/footers.

## Page furniture (repeats on every page)

- `Druckdatum: 26.06.2026 Seite: 3 von 118`
- `Leistungsverzeichnis Kurz- und Langtext`
- `Projekt: DB-DE Stammprojekt LV: 100 Muster-LV Erdbau_V05/2026`
- `Ordnungszahl Leistungsbeschreibung Menge ME Einheitspreis Gesamtbetrag in EUR in EUR`

## Structure

- Section headings: `01.07. Einschnitt` (number and title may be on separate lines).
- Section totals: `Summe 01.07. Einschnitt .........`
- Chapter notes have a TLK marker but no position: `TLK-Nr.: 01.14.`

## Caveats

- The Muster-LVs carry placeholder quantities (`1,000`, `0,000`), not real project quantities.
- German number format: decimal comma, thousands dot (`1.250,5`).
