"""API endpoints called by the page."""

from collections.abc import AsyncIterator
from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, HTTPException

from src.barcode import is_valid_barcode
from src.openfoodfacts import (
    Product,
    RateLimited,
    ServiceUnavailable,
    create_client,
    find_product,
)

router = APIRouter(prefix="/api")


async def get_client() -> AsyncIterator[httpx.AsyncClient]:
    async with create_client() as client:
        yield client


@router.get("/products/{barcode}")
async def read_product(
    barcode: str, client: Annotated[httpx.AsyncClient, Depends(get_client)]
) -> Product:
    """Look up a product by its barcode."""
    if not is_valid_barcode(barcode):
        raise HTTPException(400, "This barcode is not valid. Check the digits.")
    try:
        product = await find_product(client, barcode)
    except RateLimited as error:
        raise HTTPException(503, "Too many searches. Try again in a minute.") from error
    except ServiceUnavailable as error:
        raise HTTPException(502, "Open Food Facts is not responding. Try again soon.") from error
    if product is None:
        raise HTTPException(404, "Product not found on Open Food Facts.")
    return product
