<p align="center">
  <img src="app/img/logo.svg" alt="" width="360">
</p>

# Fridge Go

Know what is in your fridge before it expires. Scan your food, add the expiry date, and see what to eat first.

**Try it:** <https://fridge-go.vercel.app>

## What it does

- Reads a barcode with the camera, or lets you type it.
- Shows the product, with data from Open Food Facts. If something is wrong, you can correct it, and the app remembers it.
- Lets you add food without a barcode, or that Open Food Facts does not know.
- Saves it with its expiry date: pick a day, or press +3, +5 or +10 days.
- Lists your food with the first to expire at the top: red if expired, yellow if 5 days or less are left. If you remove something by mistake, you can undo it.
- Has a mascot that is happy, worried or sad, depending on what is about to expire.
- Searches Google for recipes with the products you pick, starting from what expires first.
- Keeps a history of the last 100 barcodes, to add a product again without scanning it.

There is no account: everything is saved only in your browser. The recipe search sends the names of the products you pick to Google, only when you press the button. On a phone, add the app to the home screen and open it from there.

It is an early version. What comes next is in the [issues](https://github.com/Jeremy98-alt/fridge-go/issues).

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

On a phone the camera only works over `https`, so use the live app, or the preview that Vercel creates for each pull request.

## Tests

```bash
uv run pytest
uv run ruff check
```

They cover the back end. The front end is checked by hand in a browser.

Both commands also run on GitHub for every pull request, with a check that the app starts.

## Releases

Only the maintainer can release: GitHub rejects version tags pushed by anyone else.

Merging into `main` does not change the live app. To release what is on `main`:

1. Wait for CI to be green on `main`.
2. Open [Draft a new release](https://github.com/Jeremy98-alt/fridge-go/releases/new) and type a new tag, such as `v0.3.0`, with `main` as the target.
3. Press **Generate release notes**, then **Publish release**.
4. The release workflow opens a pull request called "Set version to 0.3.0". Press **Approve workflows to run**, then merge it when CI is green.

The workflow checks that the tag is on `main` and that CI passed. Then it moves the `production` branch, which Vercel deploys. If a check fails, the release is on GitHub but the live app does not change, so look at the result in the Actions tab.

The pull request in step 4 only updates the version in `pyproject.toml` and `uv.lock`: the app is already live.

To go back to an earlier version, use the rollback in the Vercel dashboard.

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
├── fridge.js            Saves the food list and corrections in the browser
├── history.js           Saves the barcode history in the browser
├── storage.js           Reads saved data and compares barcodes, for the two files above
├── dates.js             Writes expiry dates and counts the days left
├── recipes.js           Picks the products for a recipe and writes the search
├── fonts/, img/         Typeface, logo and icons
└── vendor/              ZXing, the library that reads barcodes (zxing-wasm 3.1.9)
tests/                   Tests, which never use the network
docs/                    What each folder does, in more detail
.github/                 CI, release workflow and pull request template
```

Read more about [`app/`](docs/app.md), [`src/`](docs/src.md) and [`tests/`](docs/tests.md).

The browser finds everything in `app/` under `/static/`.

The app, code and documentation are in English. Product names are shown in Italian when Open Food Facts has them.

## Known limits

- The food list and the history live in one browser on one device. Clearing the browser data deletes them. Safari on iPhone may also delete them after about a week without opening the site: adding the app to the home screen avoids this.
- There are no alerts: open the app to see what is about to expire.
- Open Food Facts allows 15 product lookups per minute per IP address. The deployed app makes them from the server, so all users share that limit.
- Product data is written by volunteers: it can be missing or wrong. Corrections made in the app stay in your browser: they are not sent to Open Food Facts.

## Credits

Data from [Open Food Facts](https://world.openfoodfacts.org) (ODbL license). Barcode reading by [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) (MIT). Lilita One typeface (OFL).
