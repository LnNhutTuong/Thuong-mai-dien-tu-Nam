"""T07.6 — Giỏ hàng Guest/User, gộp giỏ hàng, giữ chỗ 15 phút (FEFO + Combo), giải phóng quá hạn & chống âm tồn đồng thời."""
import asyncio
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.celery_app import celery_app
from app.core.database import get_db
from app.db_models import Base
from app.main import app
from app.modules.cart.models import InventoryReservation
from app.modules.cart.service import release_expired_reservations
from app.modules.ecom_catalog.models import ComboItem, EcomProduct, ProductVariant
from app.modules.inventory.models import InventoryLot
from app.modules.products.models import Product, ProductCategory
from app.modules.users.models import User
from app.modules.warehouses.models import Warehouse
from app.seed import seed_admin, seed_dev_users, seed_permissions, seed_roles
from tests.conftest import ADMIN, DEV_PASSWORD, SALES, auth_headers


async def _seed_catalog_and_stock(session_factory, *, qty_a: int = 5, qty_b: int = 5):
    """Tạo 2 SKU đơn + 1 Combo gồm (1x SKU A + 2x SKU B) và lô tồn kho còn hạn."""
    today = datetime.now(UTC).date()
    async with session_factory() as s:
        admin_id = await s.scalar(select(User.id).where(User.email == ADMIN[0]))
        cat = ProductCategory(code="SL", name="Sấy lạnh")
        wh = Warehouse(code="TP", name="Kho thành phẩm", kind="finished_goods")
        s.add_all([cat, wh])
        await s.flush()

        sku_a = Product(sku="VCD-100G", name="Nấm 100g", category_id=cat.id, unit="hộp", product_type="finished_good")
        sku_b = Product(sku="VCD-TRA-30T", name="Trà 30 túi", category_id=cat.id, unit="hộp", product_type="finished_good")
        sku_combo = Product(sku="VCD-COMBO-01", name="Combo 01", category_id=cat.id, unit="bộ", product_type="finished_good")
        s.add_all([sku_a, sku_b, sku_combo])
        await s.flush()

        ep_a = EcomProduct(category_id=cat.id, name="Nấm Sấy Lạnh", slug="nam-say-lanh", is_published=True, certifications=[], images=[])
        ep_b = EcomProduct(category_id=cat.id, name="Trà Thảo Dược", slug="tra-thao-duoc", is_published=True, certifications=[], images=[])
        ep_combo = EcomProduct(category_id=cat.id, name="Combo Quà Tặng", slug="combo-qua-tang", is_combo=True, is_published=True, certifications=[], images=[])
        s.add_all([ep_a, ep_b, ep_combo])
        await s.flush()

        var_a = ProductVariant(ecom_product_id=ep_a.id, product_id=sku_a.id, pack_label="Hộp 100g", weight_grams=100, retail_price=Decimal("450000"), b2b_tiers=[])
        var_b = ProductVariant(ecom_product_id=ep_b.id, product_id=sku_b.id, pack_label="Hộp 30 túi", weight_grams=90, retail_price=Decimal("180000"), b2b_tiers=[])
        var_combo = ProductVariant(ecom_product_id=ep_combo.id, product_id=sku_combo.id, pack_label="Bộ Quà", weight_grams=280, retail_price=Decimal("750000"), b2b_tiers=[])
        s.add_all([var_a, var_b, var_combo])
        await s.flush()

        # Combo gồm 1 hộp Nấm 100g + 2 hộp Trà 30 túi
        s.add_all([
            ComboItem(combo_product_id=ep_combo.id, component_variant_id=var_a.id, quantity=1),
            ComboItem(combo_product_id=ep_combo.id, component_variant_id=var_b.id, quantity=2),
        ])

        lot_a = InventoryLot(
            lot_code="LOT-A-01", product_id=sku_a.id, warehouse_id=wh.id,
            initial_quantity=Decimal(qty_a), quantity_on_hand=Decimal(qty_a), reserved_quantity=Decimal(0),
            received_date=today - timedelta(days=2), expiry_date=today + timedelta(days=90), created_by_id=admin_id,
        )
        lot_b = InventoryLot(
            lot_code="LOT-B-01", product_id=sku_b.id, warehouse_id=wh.id,
            initial_quantity=Decimal(qty_b), quantity_on_hand=Decimal(qty_b), reserved_quantity=Decimal(0),
            received_date=today - timedelta(days=2), expiry_date=today + timedelta(days=60), created_by_id=admin_id,
        )
        s.add_all([lot_a, lot_b])
        await s.commit()
        return {
            "var_a": var_a.id, "var_b": var_b.id, "var_combo": var_combo.id,
            "sku_a": sku_a.id, "sku_b": sku_b.id,
            "lot_a": lot_a.id, "lot_b": lot_b.id,
            "wh_id": wh.id, "admin_id": admin_id,
        }


# ---------------- T07.2: CRUD Giỏ hàng Guest & User ----------------
async def test_guest_and_user_cart_crud(client, session_factory):
    ids = await _seed_catalog_and_stock(session_factory)
    guest_h = {"X-Cart-Session": "guest-session-001"}

    # Guest xem giỏ rỗng
    r0 = await client.get("/api/v1/ecom/cart", headers=guest_h)
    assert r0.status_code == 200 and r0.json()["total_items"] == 0

    # Guest thêm sản phẩm A (qty 2), rồi thêm tiếp cùng sản phẩm A (qty 1) -> cộng dồn = 3
    r1 = await client.post("/api/v1/ecom/cart/items", headers=guest_h, json={"variant_id": ids["var_a"], "quantity": 2})
    assert r1.status_code == 201 and r1.json()["total_items"] == 2
    r2 = await client.post("/api/v1/ecom/cart/items", headers=guest_h, json={"variant_id": ids["var_a"], "quantity": 1})
    assert r2.status_code == 201 and r2.json()["total_items"] == 3
    item_id = r2.json()["items"][0]["id"]
    assert Decimal(str(r2.json()["subtotal"])) == Decimal("1350000")

    # Cập nhật số lượng
    r3 = await client.patch(f"/api/v1/ecom/cart/items/{item_id}", headers=guest_h, json={"quantity": 2})
    assert r3.status_code == 200 and r3.json()["total_items"] == 2

    # User đăng nhập không sửa được giỏ của Guest
    user_h = await auth_headers(client, SALES)
    r_other = await client.patch(f"/api/v1/ecom/cart/items/{item_id}", headers=user_h, json={"quantity": 9})
    assert r_other.status_code == 404

    # Guest xóa món
    r4 = await client.delete(f"/api/v1/ecom/cart/items/{item_id}", headers=guest_h)
    assert r4.status_code == 200 and r4.json()["total_items"] == 0


# ---------------- T07.3: Gộp giỏ Guest -> User ----------------
async def test_merge_guest_cart_into_user_cart(client, session_factory):
    ids = await _seed_catalog_and_stock(session_factory)
    guest_h = {"X-Cart-Session": "guest-merge-001"}
    user_h = await auth_headers(client, SALES)

    # Guest chọn 2x A và 1x B
    await client.post("/api/v1/ecom/cart/items", headers=guest_h, json={"variant_id": ids["var_a"], "quantity": 2})
    await client.post("/api/v1/ecom/cart/items", headers=guest_h, json={"variant_id": ids["var_b"], "quantity": 1})
    # User sẵn có 3x A
    await client.post("/api/v1/ecom/cart/items", headers=user_h, json={"variant_id": ids["var_a"], "quantity": 3})

    # Gộp giỏ Guest vào tài khoản User
    rm = await client.post("/api/v1/ecom/cart/merge", headers=user_h, json={"session_id": "guest-merge-001"})
    assert rm.status_code == 200, rm.text
    merged = {it["variant_id"]: it["quantity"] for it in rm.json()["items"]}
    assert merged == {ids["var_a"]: 5, ids["var_b"]: 1}
    assert rm.json()["total_items"] == 6

    # Giỏ Guest đã được gộp sạch
    rg = await client.get("/api/v1/ecom/cart", headers=guest_h)
    assert rg.json()["total_items"] == 0


# ---------------- T07.4: Giữ chỗ 15 phút (FEFO + tách SKU thành phần Combo) ----------------
async def test_reserve_combo_expands_component_skus_fefo(client, session_factory):
    ids = await _seed_catalog_and_stock(session_factory, qty_a=4, qty_b=5)
    today = datetime.now(UTC).date()
    # Thêm 1 lô A HSD gần hơn (FEFO phải lấy lô này trước) và 1 lô A đã hết hạn (phải bỏ qua)
    async with session_factory() as s:
        s.add_all([
            InventoryLot(
                lot_code="LOT-A-EXPIRED", product_id=ids["sku_a"], warehouse_id=ids["wh_id"],
                initial_quantity=Decimal(10), quantity_on_hand=Decimal(10), reserved_quantity=Decimal(0),
                received_date=today - timedelta(days=30), expiry_date=today - timedelta(days=1), created_by_id=ids["admin_id"],
            ),
            InventoryLot(
                lot_code="LOT-A-FEFO", product_id=ids["sku_a"], warehouse_id=ids["wh_id"],
                initial_quantity=Decimal(1), quantity_on_hand=Decimal(1), reserved_quantity=Decimal(0),
                received_date=today - timedelta(days=10), expiry_date=today + timedelta(days=20), created_by_id=ids["admin_id"],
            ),
        ])
        await s.commit()

    guest_h = {"X-Cart-Session": "guest-combo-001"}
    # Mua 2 bộ Combo -> cần 2x SKU A (1 từ LOT-A-FEFO + 1 từ LOT-A-01) và 4x SKU B (từ LOT-B-01)
    await client.post("/api/v1/ecom/cart/items", headers=guest_h, json={"variant_id": ids["var_combo"], "quantity": 2})

    rr = await client.post("/api/v1/ecom/cart/reserve", headers=guest_h)
    assert rr.status_code == 201, rr.text
    body = rr.json()
    assert body["ttl_seconds"] == 15 * 60
    allocs = {(a["sku"], a["lot_code"]): Decimal(str(a["quantity"])) for a in body["allocations"]}
    assert allocs == {
        ("VCD-100G", "LOT-A-FEFO"): Decimal("1"),
        ("VCD-100G", "LOT-A-01"): Decimal("1"),
        ("VCD-TRA-30T", "LOT-B-01"): Decimal("4"),
    }

    # Kiểm tra reserved_quantity thực tế trong DB
    async with session_factory() as s:
        lots = {l.lot_code: l.reserved_quantity for l in (await s.scalars(select(InventoryLot))).all()}
        assert lots["LOT-A-EXPIRED"] == Decimal("0")
        assert lots["LOT-A-FEFO"] == Decimal("1")
        assert lots["LOT-A-01"] == Decimal("1")
        assert lots["LOT-B-01"] == Decimal("4")


# ---------------- T07.5: Giải phóng giữ chỗ quá hạn 15 phút & cấu hình Celery Beat ----------------
async def test_release_expired_reservations_frees_stock_and_celery_schedule(client, session_factory):
    # Kiểm tra lịch Celery Beat định kỳ mỗi 60 giây
    beat = celery_app.conf.beat_schedule["release-expired-cart-reservations-every-minute"]
    assert beat["task"] == "cart.release_expired_reservations"
    assert beat["schedule"] == 60.0

    ids = await _seed_catalog_and_stock(session_factory, qty_a=1, qty_b=1)
    h1 = {"X-Cart-Session": "guest-exp-1"}
    h2 = {"X-Cart-Session": "guest-exp-2"}

    await client.post("/api/v1/ecom/cart/items", headers=h1, json={"variant_id": ids["var_a"], "quantity": 1})
    await client.post("/api/v1/ecom/cart/items", headers=h2, json={"variant_id": ids["var_a"], "quantity": 1})

    assert (await client.post("/api/v1/ecom/cart/reserve", headers=h1)).status_code == 201
    # Khách 2 tranh mua lúc chưa hết hạn -> 409 Conflict
    assert (await client.post("/api/v1/ecom/cart/reserve", headers=h2)).status_code == 409

    # Giả lập phiếu giữ chỗ của khách 1 đã quá hạn 15 phút
    async with session_factory() as s:
        res_row = await s.scalar(select(InventoryReservation))
        res_row.expires_at = datetime.now(UTC) - timedelta(minutes=1)
        await s.commit()

    # Chạy hàm nhả tồn quá hạn (cùng logic Celery task)
    async with session_factory() as s:
        released = await release_expired_reservations(s)
        assert released == 1
        lot_a = await s.get(InventoryLot, ids["lot_a"])
        assert lot_a.reserved_quantity == Decimal("0")
        res_row = await s.scalar(select(InventoryReservation))
        assert res_row.status == "expired"

    # Khách 2 giờ mua được bình thường
    assert (await client.post("/api/v1/ecom/cart/reserve", headers=h2)).status_code == 201


# ---------------- T07.6: Test đồng thời 2 request tranh mua món cuối cùng không bị âm tồn ----------------
async def test_concurrent_two_buyers_last_item_never_oversells(tmp_path):
    """Dùng DB file SQLite riêng với NullPool để 2 request chạy đồng thời trên 2 kết nối thực sự."""
    db_file = tmp_path / "race_cart.db"
    engine = create_async_engine(
        f"sqlite+aiosqlite:///{db_file.as_posix()}",
        poolclass=NullPool,
        connect_args={"timeout": 15},
    )
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, expire_on_commit=False)

    async with factory() as s:
        await seed_roles(s)
        await seed_permissions(s)
        await seed_admin(s, *ADMIN)
        await seed_dev_users(s, DEV_PASSWORD)
        await s.commit()

    # Chỉ còn ĐÚNG 1 hộp Nấm 100g trong kho
    ids = await _seed_catalog_and_stock(factory, qty_a=1, qty_b=1)

    async def override():
        async with factory() as s:
            yield s

    app.dependency_overrides[get_db] = override
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            h1 = {"X-Cart-Session": "race-buyer-1"}
            h2 = {"X-Cart-Session": "race-buyer-2"}
            await c.post("/api/v1/ecom/cart/items", headers=h1, json={"variant_id": ids["var_a"], "quantity": 1})
            await c.post("/api/v1/ecom/cart/items", headers=h2, json={"variant_id": ids["var_a"], "quantity": 1})

            # Bắn ĐỒNG THỜI 2 request giữ chỗ món cuối cùng
            r1, r2 = await asyncio.gather(
                c.post("/api/v1/ecom/cart/reserve", headers=h1),
                c.post("/api/v1/ecom/cart/reserve", headers=h2),
            )
            statuses = sorted([r1.status_code, r2.status_code])
            assert statuses == [201, 409], f"Kỳ vọng 1 thắng (201) và 1 hết hàng (409), nhận: {statuses}"

        # Xác nhận tồn kho không bị âm (reserved_quantity == quantity_on_hand == 1)
        async with factory() as s:
            lot_a = await s.get(InventoryLot, ids["lot_a"])
            assert lot_a.quantity_on_hand == Decimal("1")
            assert lot_a.reserved_quantity == Decimal("1")
            assert (lot_a.quantity_on_hand - lot_a.reserved_quantity) == Decimal("0")
            active_res = (
                await s.scalars(select(InventoryReservation).where(InventoryReservation.status == "active"))
            ).all()
            assert len(active_res) == 1
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()


async def test_reserve_only_selected_cart_items(client, session_factory):
    ids = await _seed_catalog_and_stock(session_factory, qty_a=10, qty_b=10)
    hdrs = {"X-Cart-Session": "selective-buyer"}

    await client.post("/api/v1/ecom/cart/items", headers=hdrs, json={"variant_id": ids["var_a"], "quantity": 2})
    r_cart = await client.post("/api/v1/ecom/cart/items", headers=hdrs, json={"variant_id": ids["var_b"], "quantity": 3})
    assert r_cart.status_code == 201
    items = r_cart.json()["items"]
    item_a = next(it for it in items if it["variant_id"] == ids["var_a"])

    # Chỉ tích chọn mua món A (bỏ qua món B)
    r_res = await client.post("/api/v1/ecom/cart/reserve", headers=hdrs, json={"item_ids": [item_a["id"]]})
    assert r_res.status_code == 201
    allocs = r_res.json()["allocations"]
    assert len(allocs) == 1
    assert allocs[0]["sku"] == "VCD-100G"
    assert Decimal(allocs[0]["quantity"]) == Decimal("2")

    # Món B không bị khóa tồn kho
    async with session_factory() as s:
        lot_a = await s.get(InventoryLot, ids["lot_a"])
        lot_b = await s.get(InventoryLot, ids["lot_b"])
        assert lot_a.reserved_quantity == Decimal("2")
        assert lot_b.reserved_quantity == Decimal("0")
