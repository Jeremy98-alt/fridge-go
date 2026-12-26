"""Entry point: puts the page, the static files and the API together."""

from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from src.api import router

PAGE_DIR = Path(__file__).parent.parent / "app"

fridgego = FastAPI(title="Fridge Go")
fridgego.include_router(router)
fridgego.mount("/static", StaticFiles(directory=PAGE_DIR), name="static")


@fridgego.get("/", include_in_schema=False)
def home() -> FileResponse:
    return FileResponse(PAGE_DIR / "index.html")
