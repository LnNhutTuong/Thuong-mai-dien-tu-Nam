"""FR-ERP-06: phiếu hái từng đợt, mẻ sấy lạnh và sản lượng tổng của lô."""
from datetime import date, timedelta

from sqlalchemy import select

from app.modules.audit.models import AuditLog
from tests.conftest import ADMIN, KTV, auth_headers

TODAY = date.today().isoformat()


async def _batch(client, stage="thu_hoach", **extra):
    h = await auth_headers(client, *ADMIN)
    category = (await client.post("/api/v1/product-categories", headers=h,
                                  json={"code": "NL", "name": "Nguyen lieu"})).json()
    material = (await client.post("/api/v1/products", headers=h, json={
        "sku": "NL-1", "name": "Loi ngo", "category_id": category["id"],
        "unit": "kg", "product_type": "substrate_material"})).json()
    formula = (await client.post("/api/v1/batches/formulas", headers=h, json={
        "name": "CT", "base_bag_count": 1000, "items": [{"product_id": material["id"], "quantity": "100"}]})).json()
    batch = (await client.post("/api/v1/batches", headers=h,
                               json={"formula_id": formula["id"], "strain_source": "VCD-F1", "bag_count": 1000, **extra})).json()
    for to in ("hap_121", "uom_soi", "ra_qua_the", "thu_hoach"):
        if stage == "phoi_tron":
            break
        r = await client.post(f"/api/v1/batches/{batch['id']}/advance", headers=h, json={"to_status": to})
        assert r.status_code == 200, r.text
    return h, batch["id"]


async def _harvest(client, h, batch_id, kg, **extra):
    r = await client.post(f"/api/v1/batches/{batch_id}/harvests", headers=h, json={"fresh_kg": kg, **extra})
    assert r.status_code == 201, r.text
    return r.json()


def _run(ids, **extra):
    return {"harvest_ids": ids, "started_date": TODAY, "duration_hours": "18", "temperature_c": "25",
            "final_moisture_percent": "11.9", "dry_kg": "2", **extra}


async def test_harvests_and_drying_drive_batch_totals(client, session_factory):
    yesterday = (date.today() - timedelta(days=1)).isoformat()
    h, batch_id = await _batch(client, start_date=yesterday)
    await _harvest(client, h, batch_id, "5.2", harvest_date=yesterday)
    data = await _harvest(client, h, batch_id, "3.3")
    assert float(data["fresh_yield_kg"]) == 8.5 and data["dry_yield_kg"] is None
    first, second = (x["id"] for x in data["harvests"])

    url = f"/api/v1/batches/{batch_id}/drying-runs"
    r = await client.post(url, headers=h, json=_run([first]))
    assert r.status_code == 201, r.text
    run = r.json()["drying_runs"][0]
    assert (float(run["fresh_kg"]), float(run["fresh_to_dry_ratio"])) == (5.2, 2.6)
    assert (run["temperature_ok"], run["moisture_ok"]) == (True, True)
    # mỗi đợt hái chỉ sấy một lần
    assert (await client.post(url, headers=h, json=_run([first, second]))).status_code == 409

    r = await client.post(url, headers=h, json=_run([second], temperature_c="31", final_moisture_percent="12",
                                                     dry_kg="0.5"))
    assert r.status_code == 201, r.text
    bad = r.json()["drying_runs"][1]
    assert (bad["temperature_ok"], bad["moisture_ok"]) == (False, False)
    assert float(r.json()["dry_yield_kg"]) == 2.5

    async with session_factory() as db:
        actions = (await db.scalars(select(AuditLog.action))).all()
    assert actions.count("record_batch_harvest") == 2 and actions.count("record_batch_drying") == 2


async def test_same_day_harvests_merge_until_dried(client, session_factory):
    h, batch_id = await _batch(client)
    await _harvest(client, h, batch_id, "100", note="sáng")
    data = await _harvest(client, h, batch_id, "23", note="chiều")
    [row] = data["harvests"]
    assert (float(row["fresh_kg"]), row["note"], float(data["fresh_yield_kg"])) == (123, "sáng; chiều", 123)

    # đợt đã sấy thì không cộng thêm: hái tiếp cùng ngày mở dòng mới
    r = await client.post(f"/api/v1/batches/{batch_id}/drying-runs", headers=h, json=_run([row["id"]]))
    assert r.status_code == 201, r.text
    data = await _harvest(client, h, batch_id, "7")
    assert sorted(float(x["fresh_kg"]) for x in data["harvests"]) == [7, 123]
    assert float(data["fresh_yield_kg"]) == 130

    async with session_factory() as db:
        assert (await db.scalars(select(AuditLog.action))).all().count("record_batch_harvest") == 3


async def test_rejects_bad_input_and_wrong_stage(client):
    h, batch_id = await _batch(client, stage="phoi_tron")
    r = await client.post(f"/api/v1/batches/{batch_id}/harvests", headers=h, json={"fresh_kg": "1"})
    assert r.status_code == 422
    for to in ("hap_121", "uom_soi", "ra_qua_the", "thu_hoach"):
        await client.post(f"/api/v1/batches/{batch_id}/advance", headers=h, json={"to_status": to})

    url = f"/api/v1/batches/{batch_id}/harvests"
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    for body in ({"fresh_kg": "0"}, {"fresh_kg": "-1"}, {"fresh_kg": "1", "harvest_date": tomorrow},
                 {"fresh_kg": "1", "harvest_date": "2000-01-01"}):
        assert (await client.post(url, headers=h, json=body)).status_code == 422, body

    harvest_id = (await _harvest(client, h, batch_id, "4"))["harvests"][0]["id"]
    runs = f"/api/v1/batches/{batch_id}/drying-runs"
    for body in (_run([]), _run([999999]), _run([harvest_id], dry_kg="4.001"), _run([harvest_id], dry_kg="0"),
                 _run([harvest_id], started_date=tomorrow), _run([harvest_id], duration_hours="0")):
        assert (await client.post(runs, headers=h, json=body)).status_code == 422, body


async def test_delete_order_manual_edit_and_permissions(client):
    h, batch_id = await _batch(client)
    harvest_id = (await _harvest(client, h, batch_id, "4"))["harvests"][0]["id"]
    data = (await client.post(f"/api/v1/batches/{batch_id}/drying-runs", headers=h, json=_run([harvest_id]))).json()
    run_id = data["drying_runs"][0]["id"]

    base = f"/api/v1/batches/{batch_id}"
    assert (await client.put(base, headers=h, json={"fresh_yield_kg": "100"})).status_code == 422
    assert (await client.put(base, headers=h, json={"dry_yield_kg": "100"})).status_code == 422
    r = await client.post(f"{base}/advance", headers=h, json={"to_status": "say_lanh_dong_goi", "fresh_yield_kg": "9"})
    assert r.status_code == 422
    kept = (await client.put(base, headers=h, json={"note": "ok"})).json()
    assert (float(kept["fresh_yield_kg"]), float(kept["dry_yield_kg"])) == (4.0, 2.0)

    ktv = await auth_headers(client, KTV)
    assert (await client.post(f"{base}/harvests", headers=ktv, json={"fresh_kg": "1"})).status_code == 403
    assert (await client.delete(f"/api/v1/batches/drying-runs/{run_id}", headers=ktv)).status_code == 403

    assert (await client.delete(f"/api/v1/batches/harvests/{harvest_id}", headers=h)).status_code == 409
    after = (await client.delete(f"/api/v1/batches/drying-runs/{run_id}", headers=h)).json()
    assert after["dry_yield_kg"] is None and after["harvests"][0]["drying_run_id"] is None
    after = (await client.delete(f"/api/v1/batches/harvests/{harvest_id}", headers=h)).json()
    assert after["fresh_yield_kg"] is None and after["harvests"] == []
    assert (await client.delete(f"/api/v1/batches/harvests/{harvest_id}", headers=h)).status_code == 404


async def test_update_without_yield_fields_keeps_old_manual_numbers(client):
    h, batch_id = await _batch(client)
    base = f"/api/v1/batches/{batch_id}"
    await client.put(base, headers=h, json={"fresh_yield_kg": "7", "dry_yield_kg": "3"})
    data = (await client.put(base, headers=h, json={"note": "x"})).json()
    assert (float(data["fresh_yield_kg"]), float(data["dry_yield_kg"])) == (7.0, 3.0)


async def test_cannot_leave_harvest_stage_or_receive_until_dried(client):
    h, batch_id = await _batch(client)
    base = f"/api/v1/batches/{batch_id}"
    move = {"to_status": "say_lanh_dong_goi"}

    r = await client.post(f"{base}/advance", headers=h, json=move)
    assert r.status_code == 422 and "chưa ghi đợt hái" in r.json()["detail"]
    harvest_id = (await _harvest(client, h, batch_id, "4"))["harvests"][0]["id"]
    r = await client.post(f"{base}/advance", headers=h, json=move)
    assert r.status_code == 422 and "chưa sấy" in r.json()["detail"]

    wet = (await client.post(f"{base}/drying-runs", headers=h,
                             json=_run([harvest_id], final_moisture_percent="12"))).json()
    r = await client.post(f"{base}/advance", headers=h, json=move)
    assert r.status_code == 422 and "độ ẩm" in r.json()["detail"]

    await client.delete(f"/api/v1/batches/drying-runs/{wet['drying_runs'][0]['id']}", headers=h)
    await client.post(f"{base}/drying-runs", headers=h, json=_run([harvest_id]))
    assert (await client.post(f"{base}/advance", headers=h, json=move)).status_code == 200

    # ghi thêm đợt hái sau khi đã chuyển chặng thì phải sấy xong mới nhập kho được
    await _harvest(client, h, batch_id, "1")
    category = (await client.post("/api/v1/product-categories", headers=h,
                                  json={"code": "TP", "name": "Thanh pham"})).json()
    product = (await client.post("/api/v1/products", headers=h, json={
        "sku": "TP-1", "name": "Nam kho", "category_id": category["id"],
        "unit": "kg", "product_type": "finished_good"})).json()
    warehouse = (await client.post("/api/v1/warehouses", headers=h,
                                   json={"code": "K1", "name": "Kho lanh", "kind": "finished_goods_cold"})).json()
    r = await client.post("/api/v1/inventory/lots/receive", headers=h, json={
        "product_id": product["id"], "warehouse_id": warehouse["id"], "production_batch_id": batch_id,
        "quantity": "1", "expiry_date": (date.today() + timedelta(days=365)).isoformat()})
    assert r.status_code == 422 and "chưa sấy" in r.json()["detail"], r.text


async def test_revert_bags_rejected_at_stage_change(client):
    h, batch_id = await _batch(client, stage="phoi_tron")
    base = f"/api/v1/batches/{batch_id}"
    data = (await client.post(f"{base}/advance", headers=h,
                              json={"to_status": "hap_121", "rejected_bags": 1000})).json()
    assert data["active_bag_count"] == 0
    log_id = data["stage_logs"][-1]["id"]
    url = f"/api/v1/batches/stage-logs/{log_id}/rejected-bags"

    ktv = await auth_headers(client, KTV)
    assert (await client.delete(url, headers=ktv)).status_code == 403
    r = await client.delete(url, headers=h)
    assert r.status_code == 200, r.text
    after = r.json()
    assert (after["rejected_bag_count"], after["active_bag_count"], after["status"]) == (0, 1000, "hap_121")
    assert after["stage_logs"][-1]["rejected_bags"] == 0
    assert "trả lại 1000 bịch" in after["stage_logs"][-1]["note"]
    assert (await client.delete(url, headers=h)).status_code == 409
    assert (await client.delete("/api/v1/batches/stage-logs/999999/rejected-bags", headers=h)).status_code == 404
