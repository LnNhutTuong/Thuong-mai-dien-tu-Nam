"""FR-ERP-22: đẩy hồ sơ lô đã chốt sang Dự án 3 và theo dõi NBC-Trace."""
import json

import httpx
import pytest
from sqlalchemy import select

from app.core.config import settings
from app.modules.audit.models import AuditLog
from app.modules.trace_bridge import service
from tests.conftest import ADMIN, KTV, QUANLY, THUKHO, auth_headers
from tests.test_lot_cartons import _receive, _setup

REAL_CLIENT = httpx.AsyncClient
URL = "/api/v1/erp/trace/batches"
NBC = "/api/v1/erp/trace/nbc-status"


@pytest.fixture(autouse=True)
def _no_url(monkeypatch):
    """Không để .env của máy chạy test làm lọt request ra ngoài."""
    monkeypatch.setattr(settings, "trace_batch_sync_url", "")
    monkeypatch.setattr(settings, "trace_webhook_key", "")
    monkeypatch.setattr(settings, "trace_sync_token", "")
    monkeypatch.setattr(settings, "seed_dev_users", True)


def _fake_p3(monkeypatch, status=200, reply=None, on_request=None):
    sent = []

    def handle(request):
        sent.append((request.headers.get("authorization"), json.loads(request.content)))
        if status is None:
            raise httpx.ConnectError("down", request=request)
        return httpx.Response(status, json=reply) if reply is not None else httpx.Response(status)

    monkeypatch.setattr(service.httpx, "AsyncClient",
                        lambda **kw: REAL_CLIENT(transport=httpx.MockTransport(handle), **kw))
    monkeypatch.setattr(settings, "trace_batch_sync_url", "http://p3.test/batches")
    return sent


async def _item(client, h, batch_id):
    r = await client.get(URL, headers=h)
    assert r.status_code == 200, r.text
    return next(x for x in r.json()["items"] if x["batch_id"] == batch_id)


async def _send(client, h, batch_id):
    return await client.post(f"{URL}/{batch_id}/send", headers=h)


async def test_profile_holds_batch_history_without_cost(client):
    h, ids, wid, batch = await _setup(client)
    r = await client.post(f"/api/v1/inventory/issue-batch/{batch['id']}", headers=h, json={"warehouse_id": wid})
    assert r.status_code == 200, r.text
    lot = await _receive(client, h, ids["TP-HOP"], wid, "30", batch)
    r = await client.post(f"/api/v1/inventory/lots/{lot['id']}/cartons", headers=h, json={"units_per_carton": "20"})
    assert r.status_code == 200, r.text

    r = await client.get(f"{URL}/{batch['id']}/profile", headers=h)
    assert r.status_code == 200, r.text
    data = r.json()
    profile = data["profile"]
    assert data["blocker"] is None
    assert profile["batch_code"] == batch["batch_code"]
    assert (profile["dry_yield_kg"], profile["fresh_yield_kg"]) == ("2", "10")
    assert [s["stage"] for s in profile["stages"]][-1] == "say_lanh_dong_goi"
    assert len(profile["harvests"]) == 1 and len(profile["drying_runs"]) == 1
    [finished] = profile["finished_lots"]
    assert finished["lot_code"] == lot["lot_code"] and finished["test_codes"] is True
    assert [c["quantity"] for c in finished["cartons"]] == ["20", "10"]
    [material] = profile["materials"]
    assert material["required_quantity"] == "50"
    assert [x["quantity"] for x in material["source_lots"]] == ["50"]
    assert "cost" not in json.dumps(profile)


async def test_simulated_send_then_outdated_when_data_changes(client, session_factory):
    h, ids, wid, batch = await _setup(client)
    listing = (await client.get(URL, headers=h)).json()
    assert listing["configured"] is False and listing["can_send"] is True
    assert (await _item(client, h, batch["id"]))["state"] == "not_sent"

    r = await _send(client, h, batch["id"])
    assert r.status_code == 200, r.text
    assert (r.json()["state"], r.json()["simulated"], r.json()["error"]) == ("sent", True, None)
    assert r.json()["sent_by_name"] and r.json()["sent_at"]

    # thêm lô thành phẩm sau khi gửi -> Dự án 3 đang giữ hồ sơ cũ
    await _receive(client, h, ids["TP-HOP"], wid, "5", batch)
    item = await _item(client, h, batch["id"])
    assert (item["state"], item["finished_lot_count"]) == ("outdated", 1)
    assert (await _send(client, h, batch["id"])).json()["state"] == "sent"

    async with session_factory() as db:
        actions = (await db.scalars(select(AuditLog.action))).all()
    assert actions.count("send_batch_trace") == 2


async def test_real_send_keeps_token_and_nbc_reply(client, monkeypatch):
    h, _, _, batch = await _setup(client)
    sent = _fake_p3(monkeypatch, reply={"nbc_status": "pending", "nbc_receipt_id": "NBC-1"})
    monkeypatch.setattr(settings, "trace_sync_token", "bi-mat")
    r = await _send(client, h, batch["id"])
    assert r.status_code == 200, r.text
    body = r.json()
    assert (body["state"], body["simulated"], body["nbc_status"], body["nbc_receipt_id"]) == (
        "sent", False, "pending", "NBC-1")
    [(auth, payload)] = sent
    assert auth == "Bearer bi-mat" and payload["batch_code"] == batch["batch_code"]
    assert payload["schema"] == "mgai.batch-profile.v1"


@pytest.mark.parametrize("status, message", [(500, "từ chối (mã 500)"), (None, "Không kết nối được")])
async def test_failed_send_is_recorded_and_can_be_retried(client, monkeypatch, status, message):
    h, _, _, batch = await _setup(client)
    _fake_p3(monkeypatch, status=status)
    r = await _send(client, h, batch["id"])
    assert r.status_code == 200, r.text
    assert r.json()["state"] == "failed" and message in r.json()["error"] and r.json()["sent_at"] is None

    _fake_p3(monkeypatch)
    r = await _send(client, h, batch["id"])
    assert (r.json()["state"], r.json()["error"]) == ("sent", None)

    # gửi lại lỗi thì vẫn nhớ lần gửi thành công trước đó
    _fake_p3(monkeypatch, status=status)
    r = await _send(client, h, batch["id"])
    assert r.json()["state"] == "sent" and message in r.json()["error"] and r.json()["sent_at"]


async def test_unfinished_batch_cannot_be_sent(client):
    h, _, _, batch = await _setup(client)
    quanly = await auth_headers(client, QUANLY)
    formula_id = batch["formula_id"]
    other = (await client.post("/api/v1/batches", headers=quanly,
                               json={"formula_id": formula_id, "strain_source": "VCD-F1", "bag_count": 100})).json()
    item = await _item(client, quanly, other["id"])
    assert "Phối trộn" in item["blocker"]
    r = await _send(client, quanly, other["id"])
    assert r.status_code == 422 and "chưa chốt sản lượng" in r.json()["detail"]

    # hái thêm mà chưa sấy thì lô đã chốt cũng tạm chưa gửi được
    r = await client.post(f"/api/v1/batches/{batch['id']}/harvests", headers=quanly, json={"fresh_kg": "1"})
    assert r.status_code == 201, r.text
    assert "chưa sấy" in (await _item(client, quanly, batch["id"]))["blocker"]
    assert (await _send(client, quanly, batch["id"])).status_code == 422
    assert (await _send(client, quanly, 999999)).status_code == 404


async def test_only_manager_sends_and_others_view(client):
    _, _, _, batch = await _setup(client)
    for email in (THUKHO, KTV):
        h = await auth_headers(client, email)
        assert (await client.get(URL, headers=h)).json()["can_send"] is False
        assert (await _send(client, h, batch["id"])).status_code == 403
    client.cookies.clear()
    assert (await client.get(URL)).status_code == 401
    assert (await _send(client, await auth_headers(client, QUANLY), batch["id"])).status_code == 200


async def test_nbc_status_webhook(client, monkeypatch):
    h, _, _, batch = await _setup(client)
    body = {"batch_code": batch["batch_code"], "status": "synced", "receipt_id": "NBC-9"}
    assert (await client.post(NBC, json=body)).status_code == 503
    monkeypatch.setattr(settings, "trace_webhook_key", "khoa-p3")
    assert (await client.post(NBC, json=body)).status_code == 401
    key = {"X-Trace-Key": "khoa-p3"}
    assert (await client.post(NBC, headers=key, json={**body, "batch_code": "VCD-0000-000"})).status_code == 404
    assert (await client.post(NBC, headers=key, json={**body, "status": "abc"})).status_code == 422

    await _send(client, h, batch["id"])
    r = await client.post(NBC, headers=key, json=body)
    assert r.status_code == 204, r.text
    item = await _item(client, h, batch["id"])
    assert (item["nbc_status"], item["nbc_receipt_id"], item["state"]) == ("synced", "NBC-9", "sent")

    # gửi hồ sơ mới thì trạng thái NBC của hồ sơ cũ không còn đúng
    r = await _send(client, h, batch["id"])
    assert r.json()["nbc_status"] is None and r.json()["nbc_receipt_id"] is None


async def _simulate(client, h, batch_id, status):
    return await client.post(f"{URL}/{batch_id}/simulate-nbc", headers=h, json={"status": status})


async def test_simulated_nbc_reply_only_before_connecting(client, monkeypatch):
    h, _, _, batch = await _setup(client)
    assert (await client.get(URL, headers=h)).json()["can_simulate"] is True
    assert (await _simulate(client, h, batch["id"], "synced")).status_code == 422   # chưa gửi

    await _send(client, h, batch["id"])
    r = await _simulate(client, h, batch["id"], "synced")
    assert r.status_code == 200, r.text
    assert (r.json()["nbc_status"], r.json()["simulated"]) == ("synced", True)
    assert r.json()["nbc_receipt_id"].startswith("GIA-LAP-")
    r = await _simulate(client, h, batch["id"], "rejected")
    assert r.json()["nbc_receipt_id"] is None and "giả lập" in r.json()["nbc_message"]
    assert (await _simulate(client, await auth_headers(client, KTV), batch["id"], "synced")).status_code == 403

    # nối Dự án 3: lần gửi giả lập không còn được coi là đã gửi, và hết giả lập được
    _fake_p3(monkeypatch)
    assert (await client.get(URL, headers=h)).json()["can_simulate"] is False
    item = await _item(client, h, batch["id"])
    assert (item["state"], item["simulated"]) == ("outdated", True)
    assert (await _simulate(client, h, batch["id"], "synced")).status_code == 422
    r = await _send(client, h, batch["id"])
    assert (r.json()["state"], r.json()["simulated"], r.json()["nbc_status"]) == ("sent", False, None)


async def test_no_simulated_reply_outside_development(client, monkeypatch):
    h, _, _, batch = await _setup(client)
    monkeypatch.setattr(settings, "seed_dev_users", False)
    await _send(client, h, batch["id"])
    assert (await client.get(URL, headers=h)).json()["can_simulate"] is False
    assert (await _simulate(client, h, batch["id"], "synced")).status_code == 403
    assert (await _item(client, h, batch["id"]))["nbc_status"] is None
