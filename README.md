# Mekong Green AI — Dự án 2: ERP / WMS (Scaffold tuần 1)

Tham chiếu: SRS `MGAI-SRS-2026-V1.0`, Phần III (FR-ERP-01 → 25).
Stack theo SRS: **FastAPI (async) + SQLAlchemy 2.0 + Alembic + PostgreSQL 16 | Next.js 15 + Tailwind**.

## Chạy thử

```bash
cp .env.example .env          # đổi SECRET_KEY và mật khẩu admin
docker compose up --build
```

- Frontend: http://localhost:3000 (đăng nhập bằng `FIRST_ADMIN_EMAIL` / `FIRST_ADMIN_PASSWORD` trong `.env`)
- API docs (Swagger): http://localhost:8000/docs
- Khi `backend` khởi động nó tự chạy: `alembic upgrade head` → `python -m app.seed` → `uvicorn`.

## Chạy test backend (không cần Postgres, dùng SQLite trong bộ nhớ)

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
pytest
```

## Tài liệu trong repo

- `docs/CONTEXT.md`: trạng thái dự án (dán vào đầu chat mới)
- `docs/BACKEND.md`: cấu trúc module backend, luồng request, cách thêm module
- `docs/FRONTEND.md`: quy ước service → hook → component → app, cách thêm feature

## Tài khoản

- Admin: `FIRST_ADMIN_EMAIL` / `FIRST_ADMIN_PASSWORD` trong `.env` (Super Admin).
- Dev (khi `SEED_DEV_USERS=true`): `quanly@`, `thukho@`, `ktv@`, `sales@`, `ketoan@` `mekonggreenai.vn`, mật khẩu `DEV_USER_PASSWORD` (mặc định `Dev@12345678`). CHỈ dùng khi phát triển.

## Chờ xác nhận (không đoán)

Quyền của 5 vai trò hiện là BẢN NHÁP từ ma trận SRS (xem `docs/CONTEXT.md`). Cần mentor xác nhận.
# Thuong-mai-dien-tu-Nam
