"""API tests. Open Food Facts is mocked: no request ever leaves the machine."""

import httpx
import pytest
from fastapi.testclient import TestClient

from src.api import get_client
from src.main import fridgego

BARCODE = "3017620422003"


@pytest.fixture
def call_api():
    """Return a function that calls our API with a mocked Open Food Facts answer."""
    requests = []

    def _call_api(answer, barcode=BARCODE):
        def handler(request):
            requests.append(request)
            if isinstance(answer, Exception):
                raise answer
            return answer

        async def get_mock_client():
            transport = httpx.MockTransport(handler)
            async with httpx.AsyncClient(transport=transport, base_url="https://off") as client:
                yield client

        fridgego.dependency_overrides[get_client] = get_mock_client
        return TestClient(fridgego).get(f"/api/products/{barcode}")

    _call_api.requests = requests
    yield _call_api
    fridgego.dependency_overrides.clear()


def test_product_found(call_api):
    image_url = "https://images.openfoodfacts.org/example.jpg"
    product = {
        "product_name": "Plain yogurt",
        "product_name_it": " Yogurt bianco ",
        "brands": "Test brand",
        "quantity": "500 g",
        "image_front_url": image_url,
    }
    response = call_api(httpx.Response(200, json={"status": "success", "product": product}))
    assert response.status_code == 200
    assert response.json() == {
        "barcode": BARCODE,
        "name": "Yogurt bianco",
        "brand": "Test brand",
        "quantity": "500 g",
        "image_url": image_url,
    }
    assert call_api.requests[0].url.path == f"/api/v3.6/product/{BARCODE}.json"


def test_incomplete_data(call_api):
    product = {"product_name_it": "", "product_name": "Milk", "image_front_url": "javascript:x"}
    data = call_api(httpx.Response(200, json={"product": product})).json()
    assert data["name"] == "Milk"
    assert data["brand"] is None
    assert data["image_url"] is None


@pytest.mark.parametrize(
    ("answer", "expected_status"),
    [
        (httpx.Response(404, json={"status": "failure"}), 404),
        (httpx.Response(200, json={"status": "failure"}), 404),
        (httpx.Response(429), 503),
        (httpx.Response(500), 502),
        (httpx.Response(200, text="not json"), 502),
        (httpx.ConnectTimeout("too slow"), 502),
    ],
)
def test_failures(call_api, answer, expected_status):
    response = call_api(answer)
    assert response.status_code == expected_status
    assert response.json()["detail"]


def test_invalid_barcode_does_not_reach_open_food_facts(call_api):
    assert call_api(httpx.Response(200), barcode="123").status_code == 400
    assert call_api.requests == []


@pytest.mark.parametrize("path", ["/", "/static/app.js", "/static/manifest.webmanifest"])
def test_page_and_static_files(path):
    assert TestClient(fridgego).get(path).status_code == 200
