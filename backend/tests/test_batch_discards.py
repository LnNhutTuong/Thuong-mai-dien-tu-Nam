"""FR-ERP-05: ghi nhận hủy bịch nhiễm kèm ảnh, dãy kệ và cảnh báo hao hụt trên 3%."""
import base64

import pytest
from sqlalchemy import select

from app.core.errors import NotFoundError, ServiceUnavailableError
from app.modules.audit.models import AuditLog
from app.modules.batches import service
from app.modules.batches.models import ProductionBatchDiscard
from tests.conftest import ADMIN, KTV, QUANLY, auth_headers

JPEG = base64.b64encode(b"\xff\xd8\xff\xe0" + b"0" * 100).decode()


class MemoryStorage:
    """Đứng thay MinIO trong test."""

    def __init__(self):
        self.files: dict[str, bytes] = {}
        self.down = False

    def _check(self):
        if self.down:
            raise ServiceUnavailableError("Kho ảnh chưa sẵn sàng")

    async def put(self, key, data, content_type):
        self._check()
        self.files[key] = data

    async def get(self, key):
        self._check()
        if key not in self.files:
            raise NotFoundError("Không tìm thấy file ảnh")
        return self.files[key]

    async def remove(self, key):
        self._check()
        self.files.pop(key, None)


@pytest.fixture(autouse=True)
def storage(monkeypatch):
    memory = MemoryStorage()
    monkeypatch.setattr(service, "get_storage", lambda: memory)
    return memory


async def _batch(client, bag_count=1000):
    h = await auth_headers(client, *ADMIN)
    category = (await client.post("/api/v1/product-categories", headers=h,
                                  json={"code": "NL", "name": "Nguyen lieu"})).json()
    material = (await client.post("/api/v1/products", headers=h, json={
        "sku": "NL-1", "name": "Loi ngo", "category_id": category["id"],
        "unit": "kg", "product_type": "substrate_material"})).json()
    formula = await client.post("/api/v1/batches/formulas", headers=h, json={
        "name": "CT", "base_bag_count": 1000, "items": [{"product_id": material["id"], "quantity": "100"}]})
    assert formula.status_code == 201, formula.text
    r = await client.post("/api/v1/batches", headers=h,
                          json={"formula_id": formula.json()["id"], "strain_source": "VCD-F1", "bag_count": bag_count})
    assert r.status_code == 201, r.text
    return h, r.json()


def _body(quantity=10, **extra):
    return {"quantity": quantity, "contaminant": "trichoderma", "shelf_row": 4, "photo_base64": JPEG, **extra}


async def test_loss_warning_only_above_three_percent(client, session_factory):
    h, batch = await _batch(client)
    url = f"/api/v1/batches/{batch['id']}/discards"

    r = await client.post(url, headers=h, json=_body(30))
    assert r.status_code == 201, r.text
    assert (float(r.json()["loss_rate_percent"]), r.json()["loss_warning"]) == (3.0, False)

    r = await client.post(url, headers=h, json=_body(1, contaminant="moc_den", shelf_row=7))
    data = r.json()
    assert (float(data["loss_rate_percent"]), data["loss_warning"]) == (3.1, True)
    assert (data["rejected_bag_count"], data["active_bag_count"]) == (31, 969)
    assert [(d["quantity"], d["shelf_row"]) for d in data["discards"]] == [(1, 7), (30, 4)]

    listed = (await client.get("/api/v1/batches", headers=h)).json()
    assert listed[0]["loss_warning"] is True and "photo_base64" not in listed[0]["discards"][0]

    photo = (await client.get(f"/api/v1/batches/discards/{data['discards'][0]['id']}/photo", headers=h)).json()
    assert photo == {"content_type": "image/jpeg", "photo_base64": JPEG}
    async with session_factory() as db:
        actions = (await db.scalars(select(AuditLog.action))).all()
    assert actions.count("record_batch_discard") == 2


async def test_rejects_bad_input(client):
    h, batch = await _batch(client, bag_count=20)
    url = f"/api/v1/batches/{batch['id']}/discards"
    not_image = base64.b64encode(b"<svg onload=alert(1)>").decode()
    for body in (_body(21), _body(0), _body(shelf_row=8), _body(shelf_row=0),
                 _body(contaminant="khac"), _body(photo_base64=not_image), _body(photo_base64="@@@")):
        assert (await client.post(url, headers=h, json=body)).status_code == 422, body
    missing_photo = {k: v for k, v in _body().items() if k != "photo_base64"}
    assert (await client.post(url, headers=h, json=missing_photo)).status_code == 422
    assert (await client.get(f"/api/v1/batches/{batch['id']}", headers=h)).json()["rejected_bag_count"] == 0


async def test_delete_returns_bags_and_permissions_apply(client):
    h, batch = await _batch(client)
    url = f"/api/v1/batches/{batch['id']}/discards"
    discard_id = (await client.post(url, headers=h, json=_body(50))).json()["discards"][0]["id"]

    ktv = await auth_headers(client, KTV)  # KTV hiện chỉ có quyền xem lô
    assert (await client.post(url, headers=ktv, json=_body())).status_code == 403
    assert (await client.delete(f"/api/v1/batches/discards/{discard_id}", headers=ktv)).status_code == 403

    manager = await auth_headers(client, QUANLY)
    r = await client.delete(f"/api/v1/batches/discards/{discard_id}", headers=manager)
    assert r.status_code == 200, r.text
    assert (r.json()["rejected_bag_count"], r.json()["loss_warning"], r.json()["discards"]) == (0, False, [])
    assert (await client.delete(f"/api/v1/batches/discards/{discard_id}", headers=manager)).status_code == 404


async def test_photo_goes_to_storage_and_is_cleaned_up(client, session_factory, storage):
    h, batch = await _batch(client, bag_count=20)
    url = f"/api/v1/batches/{batch['id']}/discards"

    assert (await client.post(url, headers=h, json=_body(21))).status_code == 422
    assert storage.files == {}  # phiếu bị từ chối thì không để lại ảnh

    first = (await client.post(url, headers=h, json=_body(5))).json()["discards"][0]["id"]
    assert (await client.post(url, headers=h, json=_body(5))).status_code == 201
    assert len(storage.files) == 2
    async with session_factory() as db:
        row = (await db.execute(select(ProductionBatchDiscard.photo, ProductionBatchDiscard.photo_key)
                                .where(ProductionBatchDiscard.id == first))).one()
    assert row.photo is None and row.photo_key in storage.files

    assert (await client.delete(f"/api/v1/batches/discards/{first}", headers=h)).status_code == 200
    assert len(storage.files) == 1
    assert (await client.delete(f"/api/v1/batches/{batch['id']}", headers=h)).status_code == 204
    assert storage.files == {}


async def test_storage_down_saves_nothing_and_old_photos_still_open(client, session_factory, storage):
    h, batch = await _batch(client, bag_count=20)
    url = f"/api/v1/batches/{batch['id']}/discards"
    discard_id = (await client.post(url, headers=h, json=_body(5))).json()["discards"][0]["id"]

    storage.down = True
    assert (await client.post(url, headers=h, json=_body(5))).status_code == 503
    assert (await client.get(f"/api/v1/batches/discards/{discard_id}/photo", headers=h)).status_code == 503
    assert (await client.get(f"/api/v1/batches/{batch['id']}", headers=h)).json()["rejected_bag_count"] == 5

    # Phiếu ghi trước khi có MinIO: ảnh nằm trong database, không cần kho ảnh
    async with session_factory() as db:
        row = await db.get(ProductionBatchDiscard, discard_id)
        row.photo_key, row.photo = None, base64.b64decode(JPEG)
        await db.commit()
    r = await client.get(f"/api/v1/batches/discards/{discard_id}/photo", headers=h)
    assert r.json() == {"content_type": "image/jpeg", "photo_base64": JPEG}
