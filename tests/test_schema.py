import pytest
from pydantic import ValidationError

from boq.schema import BoQItem, normalize_unit, parse_german_number


@pytest.mark.parametrize("raw,expected", [
    ("120,5", 120.5), ("1.250,5", 1250.5), ("1,000", 1.0), ("1.250", 1250.0), ("12", 12.0), ("0,25", 0.25),
    ("12.5", 12.5),
])
def test_parse_german_number(raw, expected):
    assert parse_german_number(raw) == expected


@pytest.mark.parametrize("raw,expected", [
    ("m³", "m3"), ("qm", "m2"), ("Stück", "St"), ("Stk", "St"), ("psch.", "psch"), ("t", "t"), (" ", None), (None, None),
])
def test_normalize_unit(raw, expected):
    assert normalize_unit(raw) == expected


def test_item_normalizes_position_and_unit():
    item = BoQItem(position="01.06.0020.", einheit="m²", menge=3)
    assert item.position == "01.06.0020"
    assert item.einheit == "m2"


def test_item_rejects_bad_position():
    with pytest.raises(ValidationError):
        BoQItem(position="abc")