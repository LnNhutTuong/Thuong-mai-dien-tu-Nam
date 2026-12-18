"""Kiểm tra xóa hàng hóa / danh mục khi bảng khác (P1) đang tham chiếu qua khóa ngoại RESTRICT.
File tự chứa: bật PRAGMA foreign_keys cho SQLite (mặc định SQLite KHÔNG ép khóa ngoại nên test thường không thấy lỗi này)
và dùng 2 bảng giả mô phỏng ecom_products / product_variants của P1."""
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import ForeignKey, event, insert
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.pool import StaticPool

from app.core.base import Base
from app.core.database import get_db
from app.main import app
from app.seed import seed_admin, seed_permissions, seed_roles
from tests.conftest import ADMIN, auth_headers


class _FakeEcomRef(Base):  # giống ecom_products.category_id -> product_categories.id (RESTRICT)
    __tablename__ = "zz_test_ecom_ref"
    id: Mapped[int] = mapped_column(primary_key=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("product_categories.id", ondelete="RESTRICT"))


class _FakeVariantRef(Base):  # giống product_variants.product_id -> products.id (RESTRICT)
    __tablename__ = "zz_test_variant_ref"
    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="RESTRICT"))


@pytest_asyncio.fixture
async def fk_env():
    engine = create_async_engine("sqlite+aiosqlite://", poolclass=StaticPool,
                                 connect_args={"check_same_thread": False})

    @event.listens_for(engine.sync_engine, "connect")
    def _fk_on(dbapi_conn, _record):
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.close()

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    async with factory() as s:
        await seed_roles(s)
        await seed_permissions(s)
        await seed_admin(s, *ADMIN)
        await s.commit()

    async def override():
        async with factory() as s:
            yield s

    app.dependency_overrides[get_db] = override
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        yield client, factory
    app.dependency_overrides.clear()
    await engine.dispose()


async def _setup(client):
    h = await auth_headers(client, ADMIN[0], ADMIN[1])
    cid = (await client.post("/api/v1/product-categories", headers=h, json={"code": "TP", "name": "Thành phẩm"})).json()["id"]
    pid = (await client.post("/api/v1/products", headers=h, json={
        "sku": "VCD-SL-100G", "name": "Nấm sấy 100g", "category_id": cid, "unit": "hộp"})).json()["id"]
    return h, cid, pid


async def test_cannot_delete_product_referenced_elsewhere(fk_env):
    client, factory = fk_env
    h, _, pid = await _setup(client)
    async with factory() as s:
        await s.execute(insert(_FakeVariantRef).values(product_id=pid))
        await s.commit()
    r = await client.delete(f"/api/v1/products/{pid}", headers=h)
    assert r.status_code == 409 and "đang được sử dụng" in r.json()["detail"]
    # hàng hóa vẫn còn, và có thể ngưng sử dụng thay vì xóa
    assert len((await client.get("/api/v1/products", headers=h)).json()) == 1


async def test_cannot_delete_category_referenced_only_by_other_module(fk_env):
    client, factory = fk_env
    h, cid, pid = await _setup(client)
    assert (await client.delete(f"/api/v1/products/{pid}", headers=h)).status_code == 204  # danh mục hết hàng hóa
    async with factory() as s:
        await s.execute(insert(_FakeEcomRef).values(category_id=cid))
        await s.commit()
    r = await client.delete(f"/api/v1/product-categories/{cid}", headers=h)
    assert r.status_code == 409 and "đang được sử dụng" in r.json()["detail"]
    assert len((await client.get("/api/v1/product-categories", headers=h)).json()) == 1


async def test_delete_works_when_nothing_references(fk_env):
    client, _ = fk_env
    h, cid, pid = await _setup(client)
    assert (await client.delete(f"/api/v1/products/{pid}", headers=h)).status_code == 204
    assert (await client.delete(f"/api/v1/product-categories/{cid}", headers=h)).status_code == 204
