"""FR-ERP-09: mã thùng SSCC của lô thành phẩm và gửi sang truy xuất nguồn gốc (Dự án 3)."""
import json
from datetime import date, timedelta

import httpx
import pytest

from app.core.config import Settings, settings
from app.modules.inventory import cartons
from tests.conftest import ADMIN, KTV, QUANLY, THUKHO, auth_headers, harvest_and_dry

TODAY = date.today().isoformat()
EXPIRY = (date.today() + timedelta(days=365)).isoformat()
REAL_CLIENT = httpx.AsyncClient   # giữ bản gốc vì test thay cartons.httpx.AsyncClient


async def _setup(client):
    """Một lô sản xuất đã sấy xong, một thành phẩm và một nguyên liệu."""
    h = await auth_headers(client, *ADMIN)
    category = (await client.post("/api/v1/product-categories", headers=h, json={"code": "TP", "name": "TP"})).json()
    ids = {}
    for sku, kind, unit in (("TP-HOP", "finished_good", "hộp"), ("NL-1", "substrate_material", "kg")):
        r = await client.post("/api/v1/products", headers=h, json={
            "sku": sku, "name": sku, "category_id": category["id"], "unit": unit, "product_type": kind})
        ids[sku] = r.json()["id"]
    wid = (await client.post("/api/v1/warehouses", headers=h,
                             json={"code": "K1", "name": "Kho", "kind": "packaging"})).json()["id"]
    f = await client.post("/api/v1/batches/formulas", headers=h, json={
        "name": "CT1", "base_bag_count": 1000, "items": [{"product_id": ids["NL-1"], "quantity": "50"}]})
    await client.post("/api/v1/inventory/lots/receive", headers=h, json={
        "product_id": ids["NL-1"], "warehouse_id": wid, "quantity": "100", "expiry_date": EXPIRY})
    quanly = await auth_headers(client, QUANLY)
    b = await client.post("/api/v1/batches", headers=quanly,
                          json={"formula_id": f.json()["id"], "strain_source": "VCD-F1", "bag_count": 1000, "start_date": TODAY})
    assert b.status_code == 201, b.text
    batch = b.json()
    for status in ("hap_121", "uom_soi", "ra_qua_the", "thu_hoach", "say_lanh_dong_goi"):
        if status == "say_lanh_dong_goi":
            await harvest_and_dry(client, quanly, batch["id"])
        r = await client.post(f"/api/v1/batches/{batch['id']}/advance", headers=quanly, json={"to_status": status})
        assert r.status_code == 200, r.text
    h = await auth_headers(client, *ADMIN)
    return h, ids, wid, batch


async def _receive(client, h, product_id, wid, quantity, batch=None, mfg=TODAY):
    r = await client.post("/api/v1/inventory/lots/receive", headers=h, json={
        "product_id": product_id, "warehouse_id": wid, "quantity": quantity, "expiry_date": EXPIRY,
        "mfg_date": mfg, "production_batch_id": batch["id"] if batch else None})
    assert r.status_code == 201, r.text
    return r.json()


def _url(lot, suffix=""):
    return f"/api/v1/inventory/lots/{lot['id']}/cartons{suffix}"


def _fake_trace(monkeypatch, status=200):
    """Thay Dự án 3 bằng hàm giả, giữ lại những gì đã gửi."""
    sent = []

    def handle(request):
        sent.append((request.headers.get("authorization"), json.loads(request.content)))
        if status is None:
            raise httpx.ConnectError("down", request=request)
        return httpx.Response(status)

    monkeypatch.setattr(cartons.httpx, "AsyncClient",
                        lambda **kw: REAL_CLIENT(transport=httpx.MockTransport(handle), **kw))
    monkeypatch.setattr(settings, "trace_sync_url", "http://p3.test/lots")
    monkeypatch.setattr(settings, "trace_sync_token", "bi-mat")
    return sent


def test_sscc_format():
    # ví dụ số kiểm tra của GS1: SSCC 10614141192837465 -> 7
    assert cartons.gs1_check_digit("10614141192837465") == "7"
    assert cartons.gs1_check_digit("400638133393") == "1"     # EAN-13 4006381333931
    for prefix in ("8931234", "893123456", "8931234567"):
        code = cartons.build_sscc(prefix, 42)
        assert len(code) == 18 and code.isdigit() and code.startswith("0" + prefix) and code.endswith(
            "42" + code[-1])
        assert code[-1] == cartons.gs1_check_digit(code[:-1])
    with pytest.raises(Exception):
        cartons.build_sscc("8931234567", 10**6)


def test_sscc_prefix_setting():
    assert Settings(sscc_company_prefix="  ").sscc_company_prefix == ""
    for bad in ("123", "89312345678", "893abc789"):
        with pytest.raises(ValueError):
            Settings(sscc_company_prefix=bad)


async def test_create_and_delete_cartons(client, monkeypatch):
    monkeypatch.setattr(settings, "sscc_company_prefix", "")
    monkeypatch.setattr(settings, "trace_sync_url", "")
    h, ids, wid, batch = await _setup(client)
    lot = await _receive(client, h, ids["TP-HOP"], wid, "130", batch)

    empty = (await client.get(_url(lot), headers=h)).json()
    assert empty["cartons"] == [] and empty["editable"] and empty["test_codes"] and not empty["sync_configured"]
    assert empty["batch_code"] == batch["batch_code"]
    for bad in ("0", "-1"):
        assert (await client.post(_url(lot), headers=h, json={"units_per_carton": bad})).status_code == 422
    r = await client.post(_url(lot), headers=h, json={"units_per_carton": "0.1"})
    assert r.status_code == 422 and "1000" in r.text

    thukho = await auth_headers(client, THUKHO)
    r = await client.post(_url(lot), headers=thukho, json={"units_per_carton": "50"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert [float(c["quantity"]) for c in body["cartons"]] == [50, 50, 30]
    assert [c["seq"] for c in body["cartons"]] == [1, 2, 3]
    codes = [c["sscc"] for c in body["cartons"]]
    assert len(set(codes)) == 3 and all(c.startswith("0893000000") for c in codes)
    assert body["test_codes"] and body["synced_at"] is None and body["sync_error"] is None
    assert (await client.post(_url(lot), headers=thukho, json={"units_per_carton": "10"})).status_code == 409
    # chưa cấu hình Dự án 3 thì nút gửi lại báo rõ
    r = await client.post(_url(lot, "/sync"), headers=thukho)
    assert r.status_code == 422 and "TRACE_SYNC_URL" in r.text

    ktv = await auth_headers(client, KTV)
    assert (await client.get(_url(lot), headers=ktv)).status_code == 200
    assert (await client.post(_url(lot), headers=ktv, json={"units_per_carton": "10"})).status_code == 403
    assert (await client.delete(_url(lot), headers=ktv)).status_code == 403
    assert (await client.post(_url(lot, "/sync"), headers=ktv)).status_code == 403

    r = await client.delete(_url(lot), headers=thukho)
    assert r.status_code == 200 and r.json()["cartons"] == [], r.text
    assert (await client.delete(_url(lot), headers=thukho)).status_code == 409


async def test_requirements(client):
    h, ids, wid, batch = await _setup(client)
    raw = await _receive(client, h, ids["NL-1"], wid, "10")
    body = {"units_per_carton": "10"}
    assert (await client.post(_url(raw), headers=h, json=body)).status_code == 422
    assert (await client.get(_url({"id": 9999}), headers=h)).status_code == 404
    no_batch = await _receive(client, h, ids["TP-HOP"], wid, "10", mfg=None)
    r = await client.post(_url(no_batch), headers=h, json=body)
    assert r.status_code == 422 and "lô sản xuất" in r.text and "ngày sản xuất" in r.text


async def test_guards_on_lot(client, monkeypatch):
    monkeypatch.setattr(settings, "trace_sync_url", "")
    h, ids, wid, batch = await _setup(client)
    lot = await _receive(client, h, ids["TP-HOP"], wid, "20", batch)
    assert (await client.post(_url(lot), headers=h, json={"units_per_carton": "10"})).status_code == 200
    lot_url = f"/api/v1/inventory/lots/{lot['id']}"
    edit = {"warehouse_id": wid, "expiry_date": EXPIRY, "mfg_date": TODAY}

    r = await client.put(lot_url, headers=h, json={**edit, "quantity": "25"})
    assert r.status_code == 409 and "mã thùng" in r.text
    assert (await client.put(lot_url, headers=h, json={**edit, "mfg_date": None})).status_code == 409
    assert (await client.put(lot_url, headers=h, json={**edit, "note": "kệ mới"})).status_code == 200
    r = await client.delete(lot_url, headers=h)
    assert r.status_code == 409 and "mã thùng" in r.text

    # hàng đã rời kho thì không xóa mã thùng nữa
    r = await client.post("/api/v1/inventory/issue-fefo", headers=h, json={
        "product_id": ids["TP-HOP"], "quantity": "1"})
    assert r.status_code == 200, r.text
    assert not (await client.get(_url(lot), headers=h)).json()["editable"]
    assert (await client.delete(_url(lot), headers=h)).status_code == 409
    other = await _receive(client, h, ids["TP-HOP"], wid, "20", batch)
    r = await client.post("/api/v1/inventory/issue-fefo", headers=h, json={
        "product_id": ids["TP-HOP"], "quantity": "25"})
    assert r.status_code == 200, r.text
    assert (await client.post(_url(other), headers=h, json={"units_per_carton": "10"})).status_code == 409


async def test_sync_to_trace(client, monkeypatch):
    h, ids, wid, batch = await _setup(client)
    lot = await _receive(client, h, ids["TP-HOP"], wid, "15", batch)
    monkeypatch.setattr(settings, "sscc_company_prefix", "893123456")

    # Dự án 3 hỏng: vẫn tạo được mã, báo chưa gửi được
    _fake_trace(monkeypatch, status=500)
    r = await client.post(_url(lot), headers=h, json={"units_per_carton": "10"})
    assert r.status_code == 200, r.text
    assert len(r.json()["cartons"]) == 2 and r.json()["synced_at"] is None and "500" in r.json()["sync_error"]
    assert not r.json()["test_codes"]
    _fake_trace(monkeypatch, status=None)
    assert "kết nối" in (await client.post(_url(lot, "/sync"), headers=h)).json()["sync_error"]

    sent = _fake_trace(monkeypatch)
    r = await client.post(_url(lot, "/sync"), headers=h)
    assert r.status_code == 200 and r.json()["synced_at"] and r.json()["sync_error"] is None, r.text
    auth, payload = sent[-1]
    assert auth == "Bearer bi-mat"
    assert (payload["lot_code"], payload["batch_code"], payload["sku"]) == (
        lot["lot_code"], batch["batch_code"], "TP-HOP")
    assert (payload["mfg_date"], payload["expiry_date"], payload["test_codes"]) == (TODAY, EXPIRY, False)
    assert [c["sscc"] for c in payload["cartons"]] == [c["sscc"] for c in r.json()["cartons"]]

    # đổi HSD: Dự án 3 đang giữ ngày cũ nên phải gửi lại
    later = (date.today() + timedelta(days=400)).isoformat()
    r = await client.put(f"/api/v1/inventory/lots/{lot['id']}", headers=h,
                         json={"warehouse_id": wid, "expiry_date": later, "mfg_date": TODAY})
    assert r.status_code == 200, r.text
    assert (await client.get(_url(lot), headers=h)).json()["synced_at"] is None

    # có địa chỉ Dự án 3 thì tạo mã là tự gửi
    second = await _receive(client, h, ids["TP-HOP"], wid, "5", batch)
    r = await client.post(_url(second), headers=h, json={"units_per_carton": "10"})
    assert r.json()["synced_at"] and sent[-1][1]["lot_code"] == second["lot_code"]
