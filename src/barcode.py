"""Barcode validation."""

VALID_LENGTHS = {8, 12, 13, 14}  # EAN-8, UPC-A, EAN-13, ITF-14


def is_valid_barcode(barcode: str) -> bool:
    """Tell whether the barcode has an accepted length and a correct check digit."""
    if not (barcode.isascii() and barcode.isdigit()) or len(barcode) not in VALID_LENGTHS:
        return False
    *digits, check_digit = (int(char) for char in barcode)
    # Starting from the right, digits are weighted 3, 1, 3, 1...
    total = sum(digit * (3 if i % 2 == 0 else 1) for i, digit in enumerate(reversed(digits)))
    return (10 - total % 10) % 10 == check_digit
