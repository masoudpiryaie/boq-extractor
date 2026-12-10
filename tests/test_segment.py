from boq.segment import segment

TEXT = """01.06. Oberboden
01.06.0010. TLK-Name: DB Netz/100, TLK-Nr.: 01.06.0010.
Oberboden abtragen MLV-ERD_01060010 Oberboden profilgerecht abtragen.
1,000 m3 ......... .........
01.06.0020.
TLK-Name: DB Netz/100, TLK-Nr.: 01.06.0020.
Oberboden andecken MLV-ERD_01060020 Oberboden andecken.
1,000 m2 ......... .........
01.07.
Einschnitt
01.07.0010. TLK-Name: DB Netz/100, TLK-Nr.: 01.07.0010.
Boden lösen MLV-ERD_01070010 Boden lösen und laden.
1,000 m3 ......... .........
"""


def test_segments_and_sections():
    segs = segment(TEXT)
    assert [s.position for s in segs] == ["01.06.0010", "01.06.0020", "01.07.0010"]
    assert segs[0].section == "01.06. Oberboden"
    assert segs[1].section == "01.06. Oberboden"
    assert segs[2].section == "01.07. Einschnitt"
    assert "01.07." not in segs[1].text


def test_no_positions():
    assert segment("nur Fließtext") == []


def test_chapter_notes_do_not_leak_into_previous_position():
    text = (
        "01.14. Messtechnik\n"
        "01.14.0010. TLK-Name: DB Netz/100, TLK-Nr.: 01.14.0010.\n"
        "Pegel setzen MLV-ERD_01140010 Pegel setzen.\n"
        "1,000 St ......... .........\n"
        "TLK-Name: DB Netz/100, TLK-Nr.: 01.14.\n"
        "Hinweis für den Planer: bitte prüfen.\n"
        "01.14.0020. TLK-Name: DB Netz/100, TLK-Nr.: 01.14.0020.\n"
        "Pegel ziehen MLV-ERD_01140020 Pegel ziehen.\n"
        "1,000 St ......... .........\n"
    )
    segs = segment(text)
    assert [s.position for s in segs] == ["01.14.0010", "01.14.0020"]
    assert "Hinweis" not in segs[0].text




def test_heading_after_chapter_note():
    text = """01.03. Revisionsdokumente
01.03.0010. TLK-Name: DB Netz/40, TLK-Nr.: 01.03.0010.
Plan MLV-FSB_01030010 Plan.
1,000 psch ......... .........
02. Gleichstrom-Anlage
TLK-Name: DB Netz/40, TLK-Nr.: 02. Hinweis zum Kapitel.
02.01. Kabel und Zubehör
TLK-Name: DB Netz/40, TLK-Nr.: 02.01. Hinweis.
02.01.0010. TLK-Name: DB Netz/40, TLK-Nr.: 02.01.0010.
Kabel MLV-FSB_02010010 Kabel.
0,000 m ......... .........
"""
    segs = segment(text)
    assert segs[1].section == "02.01. Kabel und Zubehör"    