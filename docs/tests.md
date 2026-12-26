# `tests/`: tests

Automated tests for the back end, written with pytest. They never use the network: Open Food Facts is replaced by a mock.

```bash
uv run pytest
```

## What is inside

| File | What it checks |
| --- | --- |
| `test_barcode.py` | Valid barcodes are accepted, and wrong ones are rejected (bad check digit, wrong length, non-digits) |
| `test_api.py` | The product endpoint: product found, incomplete data, invalid barcode, and Open Food Facts failures. Also that the page and static files are served |

To test the API with a new Open Food Facts answer, use the `call_api` fixture in `test_api.py`.

## Not covered

The front end has no automated tests. Check the camera, barcode reading and page by hand in a browser.
