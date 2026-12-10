from boq.baseline import parse_text

TEXT = """01.06. Oberboden
01.06.0010. TLK-Name: DB Netz/100, TLK-Nr.: 01.06.0010.
Oberboden abtragen MLV-ERD_01060010 Oberboden profilgerecht
abtragen. Abgerechnet nach Fläche.
120,5 m³ ......... .........
01.06.0020. TLK-Name: DB Netz/100, TLK-Nr.: 01.06.0020.
Baustelle pauschal MLV-ERD_01060020 Einrichten.
1 psch ......... .........
01.06.0030. TLK-Name: DB Netz/100, TLK-Nr.: 01.06.0030.
Ohne Menge MLV-ERD_01060030 Text ohne Mengenzeile.
"""


def test_parse_text():
    a, b, c = parse_text(TEXT)
    assert (a.position, a.kurztext, a.menge, a.einheit) == ("01.06.0010", "Oberboden abtragen", 120.5, "m3")
    assert (b.menge, b.einheit) == (1.0, "psch")
    assert (c.menge, c.einheit) == (None, None)
    assert a.section == "01.06. Oberboden"




def test_mlv_id_with_space_is_cut_from_kurztext():
    text = """01.17. Stützwand
01.17.0120. TLK-Name: DB Netz/100, TLK-Nr.: 01.17.0120.
Stützwand aus Betonfertigteilen MLV- Erd_01170120 Systemkomponenten.
1,000 m2 ......... .........
"""
    (a,) = parse_text(text)
    assert a.kurztext == "Stützwand aus Betonfertigteilen"