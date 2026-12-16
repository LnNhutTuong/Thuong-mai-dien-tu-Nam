"""Hang so RBAC theo SRS muc 3.4 / FR-ERP-19."""

# 6 cot cua ma tran phan quyen trong SRS
MODULES = ["ecom", "batch", "warehouse", "hr", "trace", "finance"]
# FR-ERP-19: Xem/Tao/Sua/Xoa/Duyet/Xuat Excel
ACTIONS = ["view", "create", "update", "delete", "approve", "export"]

# 6 vai tro chuan (code, ten hien thi)
ROLES = [
    ("super_admin", "Super Admin"),
    ("farm_manager", "Quản lý Trại"),
    ("warehouse_keeper", "Thủ kho (WMS)"),
    ("farm_technician", "KTV Nhà nấm"),
    ("sales_cs", "Sales / CSKH"),
    ("accountant_qc", "Kế toán / QC"),
]

# ---------------------------------------------------------------------------------------------
# BẢN NHÁP quyền mặc định, suy ra từ ma trận trong SRS (Sơ đồ 6). CHỜ MENTOR XÁC NHẬN.
#   FULL = ô ghi "FULL"  -> cấp đủ 6 hành động
#   VIEW = ô có chữ khác (Xem, Duyệt, Ca/KPI, In QR...) -> tạm cấp mỗi quyền "view"
#   ô "—" -> không có dòng nào
# SRS chưa nói rõ từng ô (ví dụ "Duyệt") ứng với hành động nào, nên chưa đoán thêm.
# Chỉ áp dụng cho vai trò CHƯA có dòng quyền nào trong DB; sửa bảng role_permissions là có hiệu lực.
# ---------------------------------------------------------------------------------------------
FULL = "FULL"
VIEW = "VIEW"

DRAFT_MATRIX: dict[str, dict[str, str]] = {
    "super_admin": {m: FULL for m in MODULES},
    "farm_manager": {"ecom": VIEW, "batch": FULL, "warehouse": VIEW, "hr": VIEW, "trace": VIEW, "finance": VIEW},
    "warehouse_keeper": {"ecom": VIEW, "batch": VIEW, "warehouse": FULL, "trace": VIEW},
    "farm_technician": {"batch": VIEW, "warehouse": VIEW, "hr": VIEW, "trace": VIEW},
    "sales_cs": {"ecom": FULL, "warehouse": VIEW, "trace": VIEW, "finance": VIEW},
    "accountant_qc": {"ecom": VIEW, "batch": VIEW, "warehouse": VIEW, "hr": VIEW, "trace": VIEW, "finance": FULL},
}

# Tài khoản dev (chỉ tạo khi SEED_DEV_USERS=true): (email, họ tên, role_code)
DEV_USERS = [
    ("quanly@mekonggreenai.vn", "Dev Quản lý Trại", "farm_manager"),
    ("thukho@mekonggreenai.vn", "Dev Thủ kho", "warehouse_keeper"),
    ("ktv@mekonggreenai.vn", "Dev KTV Nhà nấm", "farm_technician"),
    ("sales@mekonggreenai.vn", "Dev Sales CSKH", "sales_cs"),
    ("ketoan@mekonggreenai.vn", "Dev Kế toán QC", "accountant_qc"),
]
