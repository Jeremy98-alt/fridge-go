# Fridge Go

Web app that tracks the food in your fridge and shows what expires first.
Current state: scan a product or write it by hand, add its expiry date, see it in a list sorted by expiry. The list is saved in the browser (`localStorage`). No alerts, accounts or database yet. Recipes are a Google search with the products the user picks. It is live at https://fridge-go.vercel.app. Planned work is in the GitHub issues.

## Commands

```bash
uv sync                                       # install dependencies
uv run uvicorn src.main:app --reload          # run at http://localhost:8000
uv run pytest                                 # all tests
uv run pytest tests/test_barcode.py           # one file
uv run ruff check                             # lint
```

Run `pytest` and `ruff check` before calling a change done.

## Structure

- `src/`: FastAPI back end. See [docs/src.md](docs/src.md).
- `app/`: plain HTML, CSS and JavaScript, no build step. See [docs/app.md](docs/app.md).
- `tests/`: pytest tests. See [docs/tests.md](docs/tests.md).

Flow: the page reads a barcode, calls `/api/products/{barcode}`, and the back end validates it and looks it up on Open Food Facts.

When a change alters what a folder does, update its file in `docs/`.

## Conventions

- App text, code and documentation are in English. Product names are in Italian when available.
- Branches start from `main` and are named `feat/<task-name>` for features, `fix/<task-name>` for fixes and `docs/<task-name>` for documentation.
- When a pull request completes an issue, write `Closes #<number>` in its Problem section.
- Every pull request follows `.github/pull_request_template.md`, with all its sections: Problem, Intent, How I proved it, Tests, Eventual Notes. `gh pr create --body` skips the template, so fill it in by hand. Only claim what was actually run.
- Assign every pull request to `Jeremy98-alt`: `gh pr create --assignee Jeremy98-alt`. GitHub pull request templates cannot set assignees.
- Pull requests go into `main` with squash and merge (`gh pr merge --squash`), so the pull request title becomes the commit title on `main`. Merge only when asked.
- CI (`.github/workflows/ci.yml`) runs on every pull request and on `main`: lint, tests, and a check that the app starts. It must pass before merging.
- Merging into `main` does not go to production. Pushing a `vMAJOR.MINOR.PATCH` tag on `main` does: `.github/workflows/release.yml` moves the `production` branch, which Vercel deploys. Never push to `production` by hand. GitHub rulesets let only admins manage `v*` tags, and protect `production` from deletion, force pushes and commits without a green CI. The maintainer releases from the GitHub site. Tag only when asked. Do not change `version` in `pyproject.toml` by hand: after each release the workflow opens a pull request that does it.
- Tests never use the network: mock Open Food Facts.
- Open Food Facts data is untrusted. Clean it in `src/openfoodfacts.py`, and show it with `textContent`, never `innerHTML`.

## Gotchas

- Vercel finds the FastAPI instance, `app` in `src/main.py`, through `[tool.vercel]` in `pyproject.toml`. It is unrelated to the `app/` folder, which is the front end.
- Files in `app/` are served under `/static/`, so link to `/static/style.css`, not `/app/style.css`.
- The camera needs `https` or `localhost`. It does not work from a phone over plain `http`.
- Open Food Facts allows 15 product lookups per minute per IP, shared by all users of the deployed app. There is no cache.
- The food list is in `localStorage`, under `fridgego.items`, the user's corrections to products under `fridgego.corrections`, and the barcode history under `fridgego.history`. Products added by hand can have `barcode: null`. Users have real data there: a change to the format must still read the old one.
- `app/vendor/` is third-party code (zxing-wasm). Do not edit it by hand.
