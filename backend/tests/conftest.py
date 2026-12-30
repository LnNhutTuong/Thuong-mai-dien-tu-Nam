import os

import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite://")
os.environ.setdefault("SECRET_KEY", "test-secret-key-for-pytest-only-0123456789")
os.environ.setdefault("FIRST_ADMIN_EMAIL", "admin@test.vn")
os.environ.setdefault("FIRST_ADMIN_PASSWORD", "Admin12345")

from app.core.config import settings
from app.core.database import get_db
from app.db_models import Base
from app.main import app
from app.seed import seed_admin, seed_dev_users, seed_permissions, seed_roles

ADMIN = ("admin@test.vn", "Admin12345")
DEV_PASSWORD = "Dev@12345678"
# email dev theo app/core/rbac.py::DEV_USERS
QUANLY, THUKHO, KTV, SALES, KETOAN = (
    "quanly@mekonggreenai.vn", "thukho@mekonggreenai.vn", "ktv@mekonggreenai.vn",
    "sales@mekonggreenai.vn", "ketoan@mekonggreenai.vn",
)


@pytest_asyncio.fixture(autouse=True)
async def _no_forced_2fa(monkeypatch):
    """Phần lớn test dùng tài khoản admin chưa bật 2FA; test_auth_security bật lại khi cần."""
    monkeypatch.setattr(settings, "enforce_admin_2fa", False)


@pytest_asyncio.fixture(autouse=True)
async def _no_ship_scan(monkeypatch):
    """Test luồng đơn hàng không quét mã, không lập phiếu; test_ship_scan và test_issue_note bật lại chốt FR-10."""
    monkeypatch.setattr(settings, "require_ship_scan", False)
    monkeypatch.setattr(settings, "require_issue_note", False)


@pytest_asyncio.fixture
async def session_factory():
    engine = create_async_engine("sqlite+aiosqlite://", poolclass=StaticPool,
                                 connect_args={"check_same_thread": False})
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    async with factory() as s:
        await seed_roles(s)
        await seed_permissions(s)
        await seed_admin(s, *ADMIN)
        await seed_dev_users(s, DEV_PASSWORD)
        await s.commit()
    yield factory
    await engine.dispose()


@pytest_asyncio.fixture
async def client(session_factory):
    async def override():
        async with session_factory() as s:
            yield s

    app.dependency_overrides[get_db] = override
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()


async def login(client, email, password):
    return await client.post("/api/v1/auth/login", json={"email": email, "password": password})


async def auth_headers(client, email, password=DEV_PASSWORD):
    """Đăng nhập và trả header Authorization. Xoá cookie cũ để không lẫn giữa các vai trò."""
    client.cookies.clear()
    r = await login(client, email, password)
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


async def harvest_and_dry(client, headers, batch_id, fresh_kg="10", dry_kg="2"):
    """Ghi một đợt hái và một mẻ sấy đạt, để lô được sang chặng Sấy lạnh & Đóng gói."""
    base = f"/api/v1/batches/{batch_id}"
    r = await client.post(f"{base}/harvests", headers=headers, json={"fresh_kg": fresh_kg})
    assert r.status_code == 201, r.text
    harvest = r.json()["harvests"][-1]
    r = await client.post(f"{base}/drying-runs", headers=headers, json={
        "harvest_ids": [harvest["id"]], "started_date": harvest["harvest_date"], "duration_hours": "18",
        "temperature_c": "25", "final_moisture_percent": "10", "dry_kg": dry_kg})
    assert r.status_code == 201, r.text
