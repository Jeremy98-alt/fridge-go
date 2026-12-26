"""Entry point: puts the page, the static files and the API together."""

from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from src.api import router

PAGE_DIR = Path(__file__).parent.parent / "app"

app = FastAPI(title="Fridge Go")
app.include_router(router)
app.mount("/static", StaticFiles(directory=PAGE_DIR), name="static")


@app.get("/", include_in_schema=False)
def home() -> FileResponse:
    return FileResponse(PAGE_DIR / "index.html")
