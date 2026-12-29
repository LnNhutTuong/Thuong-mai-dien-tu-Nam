"""FR-ERP-03 (nguồn giống gốc) và FR-ERP-04 (đẩy ngưỡng theo chặng xuống ThingsBoard)."""
import httpx
import pytest
from sqlalchemy import select

from app.core.config import settings
from app.modules.audit.models import AuditLog
from app.modules.climate import client as climate_client
from tests.conftest import ADMIN, KTV, SALES, auth_headers
from tests.test_batch_harvest import _batch


async def _advance(client, h, batch_id, to):
    r = await client.post(f"/api/v1/batches/{batch_id}/advance", headers=h, json={"to_status": to})
    assert r.status_code == 200, r.text
    return r.json()


async def _climate(client, h, batch_id):
    r = await client.get(f"/api/v1/climate/batches/{batch_id}", headers=h)
    assert r.status_code == 200, r.text
    return r.json()


async def test_strain_source_required_saved_and_kept(client):
    h, batch_id = await _batch(client, stage="phoi_tron")
    batch = (await client.get(f"/api/v1/batches/{batch_id}", headers=h)).json()
    assert batch["strain_source"] == "VCD-F1"
    for bad in ({}, {"strain_source": "   "}):
        r = await client.post("/api/v1/batches", headers=h,
                              json={"formula_id": batch["formula_id"], "bag_count": 1, **bad})
        assert r.status_code == 422, r.text
    r = await client.put(f"/api/v1/batches/{batch_id}", headers=h, json={"strain_source": "  Trại A  "})
    assert r.json()["strain_source"] == "Trại A"
    # không gửi trường này (hoặc gửi trống) thì giữ nguyên
    for body in ({"note": "x"}, {"strain_source": "  "}):
        r = await client.put(f"/api/v1/batches/{batch_id}", headers=h, json=body)
        assert r.json()["strain_source"] == "Trại A"
    r = await client.get(f"/api/v1/erp/trace/batches/{batch_id}/profile", headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["profile"]["strain_source"] == "Trại A"


async def test_stage_change_pushes_targets_of_new_stage(client, session_factory):
    h, batch_id = await _batch(client, stage="phoi_tron")
    await _advance(client, h, batch_id, "hap_121")
    data = await _climate(client, h, batch_id)
    assert data["target"] is None and data["syncs"] == [] and data["live"] is False

    await _advance(client, h, batch_id, "uom_soi")
    data = await _climate(client, h, batch_id)
    assert data["target"]["temp_min"] == 26 and data["target"]["humidity_max"] == 80
    assert [(s["stage"], s["status"]) for s in data["syncs"]] == [("uom_soi", "simulated")]

    await _advance(client, h, batch_id, "ra_qua_the")
    data = await _climate(client, h, batch_id)
    assert data["syncs"][0]["values"]["co2_max"] == 1000 and data["syncs"][0]["values"]["pressure_max"] == 15

    await _advance(client, h, batch_id, "thu_hoach")  # giữ ngưỡng ra quả thể, không gửi thêm
    data = await _climate(client, h, batch_id)
    assert data["target"] is None and len(data["syncs"]) == 2
    assert (await client.post(f"/api/v1/climate/batches/{batch_id}/resend", headers=h)).status_code == 422
    async with session_factory() as s:
        rows = (await s.scalars(select(AuditLog).where(AuditLog.action == "sync_climate_target"))).all()
        assert len(rows) == 2


async def test_edit_target_validates_and_is_used_next_time(client):
    h, batch_id = await _batch(client, stage="phoi_tron")
    put = lambda stage, body: client.put(f"/api/v1/climate/targets/{stage}", headers=h, json=body)
    assert (await put("uom_soi", {"temp_min": 31, "temp_max": 27})).status_code == 422
    assert (await put("uom_soi", {})).status_code == 422
    assert (await put("uom_soi", {"humidity_min": 101})).status_code == 422
    assert (await put("hap_121", {"temp_min": 20})).status_code == 422
    r = await put("uom_soi", {"temp_min": 27, "temp_max": 29})
    assert r.status_code == 200 and r.json()["is_default"] is False
    listed = {t["stage"]: t for t in (await client.get("/api/v1/climate/targets", headers=h)).json()}
    assert list(listed) == ["uom_soi", "ra_qua_the", "say_lanh_dong_goi"]
    assert listed["uom_soi"]["values"]["humidity_min"] is None and listed["ra_qua_the"]["is_default"] is True

    await _advance(client, h, batch_id, "hap_121")
    await _advance(client, h, batch_id, "uom_soi")
    assert (await _climate(client, h, batch_id))["syncs"][0]["values"]["temp_max"] == 29
    r = await client.post(f"/api/v1/climate/batches/{batch_id}/resend", headers=h)
    assert r.status_code == 200 and len(r.json()["syncs"]) == 2


async def test_climate_permissions(client):
    h, batch_id = await _batch(client, stage="phoi_tron")
    ktv = await auth_headers(client, KTV)  # có batch:view, không có batch:update
    assert (await client.get("/api/v1/climate/targets", headers=ktv)).status_code == 200
    assert (await client.put("/api/v1/climate/targets/uom_soi", headers=ktv, json={"temp_min": 1})).status_code == 403
    assert (await client.post(f"/api/v1/climate/batches/{batch_id}/resend", headers=ktv)).status_code == 403
    sales = await auth_headers(client, SALES)
    assert (await client.get("/api/v1/climate/targets", headers=sales)).status_code == 403


@pytest.fixture
def live(monkeypatch):
    monkeypatch.setattr(settings, "thingsboard_url", "https://tb.test")
    monkeypatch.setattr(settings, "thingsboard_token", "tok")
    monkeypatch.setattr(settings, "thingsboard_target_device_id", "dev-1")


async def test_live_push_sent_and_failure_does_not_block_stage(client, monkeypatch, live):
    sent = []

    async def ok(attributes, transport=None):
        sent.append(attributes)

    monkeypatch.setattr(climate_client, "push_attributes", ok)
    h, batch_id = await _batch(client, stage="phoi_tron")
    await _advance(client, h, batch_id, "hap_121")
    await _advance(client, h, batch_id, "uom_soi")
    data = await _climate(client, h, batch_id)
    assert data["live"] is True and data["syncs"][0]["status"] == "sent"
    (key, value), = sent[0].items()
    assert key.startswith("nguong_VCD-") and value["stage"] == "uom_soi" and value["temp_min"] == 26

    async def down(attributes, transport=None):
        raise climate_client.ClimatePushError("Không kết nối được ThingsBoard: ConnectError")

    monkeypatch.setattr(climate_client, "push_attributes", down)
    batch = await _advance(client, h, batch_id, "ra_qua_the")
    assert batch["status"] == "ra_qua_the"
    data = await _climate(client, h, batch_id)
    assert data["syncs"][0]["status"] == "failed" and "ThingsBoard" in data["syncs"][0]["error"]

    async def crash(attributes, transport=None):
        raise RuntimeError("lỗi lạ")

    monkeypatch.setattr(climate_client, "push_attributes", crash)
    await _advance(client, h, batch_id, "thu_hoach")
    assert (await client.get(f"/api/v1/batches/{batch_id}", headers=h)).json()["status"] == "thu_hoach"


async def test_push_attributes_http(live):
    seen = []

    def handler(request):
        seen.append((request.method, request.url.path, request.headers.get("X-Authorization")))
        return httpx.Response(200)

    await climate_client.push_attributes({"a": 1}, transport=httpx.MockTransport(handler))
    assert seen == [("POST", "/api/plugins/telemetry/DEVICE/dev-1/attributes/SHARED_SCOPE", "Bearer tok")]
    with pytest.raises(climate_client.ClimatePushError):
        await climate_client.push_attributes({"a": 1}, transport=httpx.MockTransport(lambda r: httpx.Response(500)))
