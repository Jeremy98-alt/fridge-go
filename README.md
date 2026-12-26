# Fridge Go

Know what is in your fridge before it expires. A web app that keeps track of your food and warns you before it goes bad.

**Current status:** early version. Scan a product, add its expiry date, and find it in a list with the first to expire at the top. The list is saved only in your browser. Alerts, accounts and the database come later.

## Run it on a Mac

You only need [uv](https://docs.astral.sh/uv/), which also installs Python:

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
```

Then, from the project folder:

```bash
uv sync
uv run uvicorn src.main:app --reload
```

The app runs at <http://localhost:8000> and uses the Mac's webcam. The API documentation is at <http://localhost:8000/docs>.

On a phone the camera only works over `https`, so you need the deployed app.

## Tests

```bash
uv run pytest
uv run ruff check
```

## Releases

Only the maintainer can release: GitHub rejects version tags pushed by anyone else.

Merging into `main` does not change the live app. To release what is on `main`, push a version tag:

```bash
git switch main && git pull
git tag -a v0.2.0 -m "Short description"
git push origin v0.2.0
```

The release workflow checks that the tag is on `main` and that CI passed. Then it moves the `production` branch, which Vercel deploys, and creates a GitHub release. To go back to an earlier version, use the rollback in the Vercel dashboard.

## Project layout

```text
src/                     Back end, in Python
├── main.py              Entry point: puts the page and the API together
├── api.py               The /api/products/{barcode} endpoint
├── barcode.py           Checks that a barcode is valid
└── openfoodfacts.py     Looks products up on Open Food Facts
app/                     Front end, sent to the browser as it is
├── index.html           The page
├── style.css            Colors and layout
├── app.js               Camera, barcode reading, result, food list on the page
├── fridge.js            Saves the food list in the browser, counts the days left
├── fonts/, img/         Typeface, logo and icons
└── vendor/              ZXing, the library that reads barcodes (zxing-wasm 3.1.9)
tests/                   Tests, which never use the network
```

The browser finds everything in `app/` under `/static/`.

The app, code and documentation are in English. Product names are shown in Italian when Open Food Facts has them.

## Known limits

- The food list lives in one browser on one device. Clearing the browser data deletes it. Safari on iPhone may also delete it after about a week without opening the site: adding the app to the home screen avoids this.
- Only products found on Open Food Facts can be added.
- Open Food Facts allows 15 product lookups per minute per IP address. The deployed app makes them from the server, so all users share that limit.
- Product data is written by volunteers: it can be missing or wrong.

## Credits

Data from [Open Food Facts](https://world.openfoodfacts.org) (ODbL license). Barcode reading by [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) (MIT). Lilita One typeface (OFL).
