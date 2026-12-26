"""Product lookup on Open Food Facts."""

import httpx
from pydantic import BaseModel

BASE_URL = "https://world.openfoodfacts.org"
# Open Food Facts asks every app to identify itself.
USER_AGENT = "FridgeGo/0.1 (https://github.com/Jeremy98-alt/fridge-go)"
FIELDS = "code,product_name,product_name_it,brands,quantity,image_front_url"


class Product(BaseModel):
    barcode: str
    name: str | None = None
    brand: str | None = None
    quantity: str | None = None
    image_url: str | None = None


class ServiceUnavailable(Exception):
    """Open Food Facts did not answer, or answered in an unexpected way."""


class RateLimited(ServiceUnavailable):
    """The per-minute request limit was exceeded."""


def create_client() -> httpx.AsyncClient:
    return httpx.AsyncClient(
        base_url=BASE_URL,
        headers={"User-Agent": USER_AGENT},
        timeout=8,
        follow_redirects=True,
    )


async def find_product(client: httpx.AsyncClient, barcode: str) -> Product | None:
    """Return the product, or None if Open Food Facts does not know it."""
    try:
        response = await client.get(
            f"/api/v3.6/product/{barcode}.json", params={"fields": FIELDS, "lc": "it"}
        )
        if response.status_code == 404:
            return None
        if response.status_code == 429:
            raise RateLimited
        response.raise_for_status()
        payload = response.json()
    except (httpx.HTTPError, ValueError) as error:
        raise ServiceUnavailable from error

    data = payload.get("product") if isinstance(payload, dict) else None
    if not isinstance(data, dict) or not data:
        return None
    return Product(
        barcode=barcode,
        name=_clean_text(data.get("product_name_it")) or _clean_text(data.get("product_name")),
        brand=_clean_text(data.get("brands")),
        quantity=_clean_text(data.get("quantity")),
        image_url=_clean_image_url(data.get("image_front_url")),
    )


def _clean_text(value: object) -> str | None:
    # The data is written by volunteers: anything can show up here, even blank strings.
    return value.strip() or None if isinstance(value, str) else None


def _clean_image_url(value: object) -> str | None:
    url = _clean_text(value)
    return url if url and url.startswith("https://") else None
