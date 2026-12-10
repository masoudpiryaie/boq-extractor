import pymupdf
from fastapi.testclient import TestClient

from boq.api import app

client = TestClient(app)

LV = """01.06. Oberboden
01.06.0010. TLK-Name: DB Netz/100, TLK-Nr.: 01.06.0010.
Oberboden abtragen MLV-ERD_01060010 Oberboden profilgerecht abtragen.
120,5 m3 ......... .........
01.06.0020. TLK-Name: DB Netz/100, TLK-Nr.: 01.06.0020.
Baustelle einrichten MLV-ERD_01060020 Einrichten.
1,000 psch ......... .........
"""


def make_pdf(text: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((40, 60), text, fontsize=9)
    data = doc.tobytes()
    doc.close()
    return data


def post(data: bytes, name="lv.pdf", **form):
    return client.post("/extract", files={"file": (name, data, "application/pdf")}, data=form)


def test_health():
    assert client.get("/health").json()["ok"] is True


def test_extract_pdf_without_llm():
    r = post(make_pdf(LV))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["source"] == "lv.pdf"
    assert body["stats"]["positions"] == 2 and not body["stats"]["with_llm"]
    first = body["rows"][0]
    assert (first["position"], first["menge"], first["einheit"]) == ("01.06.0010", 120.5, "m3")
    assert "120,5" in first["source_text"]


def test_rejects_non_pdf():
    assert post(b"hello", name="x.pdf").status_code == 400


def test_pdf_without_positions_is_422():
    assert post(make_pdf("nur Fliesstext")).status_code == 422


def test_llm_requested_but_not_configured(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    r = post(make_pdf(LV), use_llm="true")
    assert r.status_code == 400 and "GEMINI_API_KEY" in r.json()["detail"]


def test_cors_allows_local_ui_only():
    ok = client.get("/health", headers={"Origin": "http://localhost:3000"})
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:3000"
    other = client.get("/health", headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in other.headers