# Quy ước Backend (FastAPI + SQLAlchemy 2.0 async + Alembic)

## Cấu trúc
    backend/app/
      core/            # config, database, security, rbac (hằng số), errors, base
      modules/<ten>/   # auth, users, audit, warehouses, ...
        models.py      # bảng SQLAlchemy
        schemas.py     # Pydantic: dữ liệu vào/ra API
        service.py     # NGHIỆP VỤ + giao dịch DB (commit) + ghi audit
        router.py      # mỏng: nhận request -> gọi service -> trả response
      db_models.py     # import mọi model (Alembic cần)
      api_router.py    # gom router các module
      main.py          # tạo app, bắt lỗi AppError -> mã HTTP
      seed.py          # vai trò, quyền, admin, tài khoản dev

## Luồng một request (ví dụ POST /warehouses)
    router.create_warehouse
      -> Depends(require_permission("warehouse","create"))  # kiểm quyền (modules/auth/deps.py)
      -> service.create_warehouse(db, actor, body, ip)      # nghiệp vụ
           -> kiểm tra, ghi DB, write_audit(...), commit
           -> lỗi nghiệp vụ: raise ConflictError/NotFoundError (core/errors.py)
      <- main.py đổi lỗi thành {"detail": "..."} + mã HTTP

## Quy tắc
- Router không chứa nghiệp vụ. Service không biết HTTP (không dùng HTTPException).
- Service tự commit; mỗi thao tác ghi quan trọng đều gọi write_audit.
- Module A chỉ import module B ở tầng service/models, không import router của nhau.
- Quyền dùng cặp (module, action) khớp core/rbac.py: ecom|batch|warehouse|hr|trace|finance x view|create|update|delete|approve|export.

## Thêm module mới (ví dụ batches)
1. app/modules/batches/{__init__,models,schemas,service,router}.py
2. Thêm import model vào app/db_models.py
3. Thêm include_router vào app/api_router.py
4. Tạo migration:  docker compose exec -u $(id -u):$(id -g) backend alembic revision --autogenerate -m "mo ta"
   (kiểm tra file sinh ra, rồi backend khởi động lại sẽ tự upgrade; hoặc chạy: alembic upgrade head)
5. Viết test trong tests/test_<module>.py (mẫu: tests/test_warehouses.py)
Mẫu để sao chép: app/modules/warehouses.
