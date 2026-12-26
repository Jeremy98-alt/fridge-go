# `src/`: back end

The Python server, built with FastAPI. It serves the page and looks products up on Open Food Facts. It stores nothing.

## What is inside

| File | Role |
| --- | --- |
| `main.py` | Entry point: creates the app (`app`) and serves the page, static files and API |
| `api.py` | The `/api/products/{barcode}` endpoint, and the error messages users see |
| `barcode.py` | Checks the length (8, 12, 13 or 14 digits) and the check digit |
| `openfoodfacts.py` | Calls Open Food Facts and cleans the data it returns |

## The endpoint

`GET /api/products/{barcode}` returns `barcode`, `name`, `brand`, `quantity` and `image_url`. Every field except `barcode` can be `null`. The name is in Italian when available.

| Status | Meaning |
| --- | --- |
| 200 | Product found |
| 400 | Invalid barcode; Open Food Facts is not called |
| 404 | Open Food Facts does not know the product |
| 502 | Open Food Facts did not answer, or answered in an unexpected way |
| 503 | Open Food Facts rate limit exceeded |

Interactive API documentation is at `/docs` while the app is running.
