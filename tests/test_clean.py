from boq.clean import clean_pages

HEADER = "Leistungsverzeichnis Kurz- und Langtext\nProjekt: Demo LV: 100 Muster\nOrdnungszahl Leistungsbeschreibung Menge ME"


def page(n, body):
    return f"{HEADER}\n{body}\nDruckdatum: 26.06.2026 Seite: {n} von 4"


def test_removes_headers_and_footers_but_keeps_quantity_lines():
    pages = [
        page(i, f"01.01.00{i}0. TLK-Name: X, TLK-Nr.: 01.01.00{i}0.\nBeton liefern\n1,000 m3 ......... .........")
        for i in range(1, 5)
    ]
    text = clean_pages(pages)
    assert "Druckdatum" not in text
    assert "Leistungsverzeichnis Kurz- und Langtext" not in text
    assert text.count("1,000 m3 .........") == 4
    assert text.count("TLK-Name") == 4


def test_drops_sum_lines():
    pages = [page(i, "Summe 01.01. Demo .........") for i in range(1, 4)]
    assert "Summe" not in clean_pages(pages)