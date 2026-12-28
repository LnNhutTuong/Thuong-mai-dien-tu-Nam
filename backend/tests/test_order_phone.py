"""Số điện thoại Việt Nam trên đơn tạo từ ERP."""

import pytest

from app.core.phone import normalize_vn_phone
from tests.test_order_reserve import _ready


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("0912345678", "0912345678"),
        ("0321 234 567", "0321234567"),
        ("056.123.4567", "0561234567"),
        ("070-123-4567", "0701234567"),
        ("+84 912 345 678", "0912345678"),
        ("84912345678", "0912345678"),
        ("0886123456", "0886123456"),
        ("(0296) 3841 234", "02963841234"),
        ("+842963841234", "02963841234"),
    ],
)
def test_accepts_and_normalizes(raw, expected):
    assert normalize_vn_phone(raw) == expected


@pytest.mark.parametrize(
    "raw",
    [
        "12345678",
        "091234567",  # thiếu số
        "09123456789",  # thừa số
        "0123456789",  # đầu 01 đã bỏ
        "0412345678",
        "19001234",
        "0912abc678",
        "+1 202 555 0100",
        "０９１２３４５６７８",  # chữ số toàn góc
    ],
)
def test_rejects(raw):
    with pytest.raises(ValueError):
        normalize_vn_phone(raw)


async def test_manual_order_validates_phone(client):
    h, p = await _ready(client)

    async def create(phone):
        return await client.post(
            "/api/v1/orders",
            headers=h,
            json={
                "order_type": "b2c",
                "customer_name": "Khách",
                "customer_phone": phone,
                "items": [{"product_id": p["id"], "quantity": 1, "unit_price": "1000"}],
            },
        )

    bad = await create("12345")
    assert bad.status_code == 422 and "Số điện thoại" in bad.text

    ok = await create("+84 912.345.678")
    assert ok.status_code == 201, ok.text
    assert ok.json()["customer_phone"] == "0912345678"

    # Không bắt buộc: để trống vẫn tạo được
    empty = await create("  ")
    assert empty.status_code == 201, empty.text
    assert empty.json()["customer_phone"] is None
