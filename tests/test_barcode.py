import pytest

from src.barcode import is_valid_barcode


@pytest.mark.parametrize("barcode", ["3017620422003", "96385074", "036000291452"])
def test_valid_barcodes(barcode):
    assert is_valid_barcode(barcode)


@pytest.mark.parametrize("barcode", ["3017620422004", "123", "", "30176204220a3", "٣٠١٧٦٢٠٤"])
def test_invalid_barcodes(barcode):
    assert not is_valid_barcode(barcode)
