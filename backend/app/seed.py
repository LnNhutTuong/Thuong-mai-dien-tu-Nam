"""Seed vai trò, quyền, admin đầu tiên và (tuỳ chọn) tài khoản dev. Chạy lại nhiều lần vẫn an toàn."""
import asyncio

from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.rbac import ACTIONS, DEV_USERS, DRAFT_MATRIX, FULL, ROLES
from app.core.security import hash_password
from app.modules.ecom_catalog.models import ComboItem, EcomProduct, ProductVariant
from app.modules.products.models import Product, ProductCategory
from app.modules.users.models import Role, RolePermission, User


async def seed_roles(db: AsyncSession) -> None:
    for code, name in ROLES:
        if not await db.scalar(select(Role.id).where(Role.code == code)):
            db.add(Role(code=code, name=name))
    await db.flush()


async def seed_permissions(db: AsyncSession) -> None:
    """Chỉ điền quyền nháp cho vai trò CHƯA có dòng quyền nào, để chỉnh tay trong DB không bị ghi đè."""
    for code, modules in DRAFT_MATRIX.items():
        role = await db.scalar(select(Role).where(Role.code == code))
        has_any = await db.scalar(select(func.count(RolePermission.id)).where(RolePermission.role_id == role.id))
        if has_any:
            continue
        for module, level in modules.items():
            actions = ACTIONS if level == FULL else ["view"]
            for action in actions:
                db.add(RolePermission(role_id=role.id, module=module, action=action))
    await db.flush()


async def seed_user(db: AsyncSession, email: str, full_name: str, password: str, role_code: str) -> None:
    if await db.scalar(select(User.id).where(User.email == email)):
        return
    role = await db.scalar(select(Role).where(Role.code == role_code))
    db.add(User(email=email, account_name=full_name, password_hash=hash_password(password), role_id=role.id))
    await db.flush()


async def seed_admin(db: AsyncSession, email: str, password: str) -> None:
    await seed_user(db, email, "Super Admin", password, "super_admin")


async def seed_dev_users(db: AsyncSession, password: str) -> None:
    for email, full_name, role_code in DEV_USERS:
        await seed_user(db, email, full_name, password, role_code)


async def seed_ecom_catalog(db: AsyncSession) -> None:
    """Seed danh mục, SKU mẫu và sản phẩm TMĐT Nấm Vân Chi Đỏ (chạy lại an toàn)."""
    cats = [
        ("SAY-LANH", "Nấm Vân Chi Đỏ Sấy Lạnh", "Nấm sấy lạnh bơm nhiệt 20-30°C bảo toàn Cinnabarin"),
        ("TRA-THAO-DUOC", "Trà Túi Lọc Thảo Dược", "Trà Nấm Vân Chi Đỏ kết hợp thảo dược"),
        ("CAO-VIEN", "Cao Chiết & Viên Nang", "Cao chiết lỏng và viên nang Beta-Glucan"),
        ("PHOI-GIONG", "Bịch Phôi Giống Chuẩn", "Bịch phôi P. sanguineus chuẩn hóa cho HTX"),
        ("COMBO", "Combo Quà Tặng Sức Khỏe", "Bộ quà tặng dược liệu cao cấp"),
    ]
    cat_map: dict[str, int] = {}
    for code, name, desc in cats:
        cat_id = await db.scalar(select(ProductCategory.id).where(ProductCategory.code == code))
        if not cat_id:
            c = ProductCategory(code=code, name=name, description=desc, is_active=True)
            db.add(c)
            await db.flush()
            cat_id = c.id
        cat_map[code] = cat_id

    skus = [
        ("VCD-SL-50G", "8938556001005", "Nấm Vân Chi Đỏ Sấy Lạnh 50g", "SAY-LANH", "hộp", "50g", "finished_good"),
        ("VCD-SL-100G", "8938556001012", "Nấm Vân Chi Đỏ Sấy Lạnh 100g", "SAY-LANH", "hộp", "100g", "finished_good"),
        ("VCD-SL-250G", "8938556001029", "Nấm Vân Chi Đỏ Sấy Lạnh 250g", "SAY-LANH", "hộp", "250g", "finished_good"),
        ("VCD-TRA-30T", "8938556001036", "Trà Vân Chi Đỏ 30 túi lọc", "TRA-THAO-DUOC", "hộp", "30 túi", "finished_good"),
        ("VCD-CAO-250ML", "8938556001043", "Cao Chiết Lỏng Vân Chi Đỏ 250ml", "CAO-VIEN", "chai", "250ml", "finished_good"),
        ("VCD-VIEN-60V", "8938556001050", "Viên Nang Beta-Glucan 60 viên", "CAO-VIEN", "hộp", "60 viên", "finished_good"),
        ("VCD-PHOI-2000", None, "Bịch Phôi Giống P. sanguineus", "PHOI-GIONG", "bịch", "1.2kg", "spawn_supply"),
    ]
    prod_map: dict[str, int] = {}
    for sku, gtin, name, cat_code, unit, spec, ptype in skus:
        pid = await db.scalar(select(Product.id).where(Product.sku == sku))
        if not pid:
            p = Product(sku=sku, gtin=gtin, name=name, category_id=cat_map[cat_code],
                        unit=unit, spec=spec, product_type=ptype)
            db.add(p)
            await db.flush()
            pid = p.id
        prod_map[sku] = pid

    nam_slug = "nam-van-chi-do-say-lanh-nguyen-tai"
    nam_id = await db.scalar(select(EcomProduct.id).where(EcomProduct.slug == nam_slug))
    if not nam_id:
        nam = EcomProduct(
            category_id=cat_map["SAY-LANH"],
            name="Nấm Vân Chi Đỏ Sấy Lạnh Nguyên Tai",
            slug=nam_slug,
            short_desc="Giàu Cinnabarin & Beta-Glucan, sấy lạnh 25°C giữ nguyên hoạt chất sinh học.",
            uses="Tăng đề kháng, hỗ trợ miễn dịch, chống oxy hóa",
            certifications=["GACP-WHO", "Pasteur", "AI Sạch mốc"],
            is_combo=False,
            default_batch_code="VCD-2026-012",
            sort_order=1,
        )
        db.add(nam)
        await db.flush()
        nam_id = nam.id
        tiers = [{"min_qty": 10, "tier_1": "390000", "tier_2": "365000", "tier_3": "340000"}]
        db.add_all([
            ProductVariant(ecom_product_id=nam_id, product_id=prod_map["VCD-SL-50G"], pack_label="Hộp 50g",
                           weight_grams=50, retail_price=Decimal("250000"), compare_at_price=Decimal("290000")),
            ProductVariant(ecom_product_id=nam_id, product_id=prod_map["VCD-SL-100G"], pack_label="Hộp 100g",
                           weight_grams=100, retail_price=Decimal("450000"), compare_at_price=Decimal("520000"),
                           b2b_tiers=tiers),
            ProductVariant(ecom_product_id=nam_id, product_id=prod_map["VCD-SL-250G"], pack_label="Hộp 250g",
                           weight_grams=250, retail_price=Decimal("990000"), compare_at_price=Decimal("1150000")),
        ])
        await db.flush()

    tra_slug = "tra-tui-loc-van-chi-do-30-tui"
    tra_id = await db.scalar(select(EcomProduct.id).where(EcomProduct.slug == tra_slug))
    if not tra_id:
        tra = EcomProduct(
            category_id=cat_map["TRA-THAO-DUOC"],
            name="Trà Túi Lọc Nấm Vân Chi Đỏ (30 Túi)",
            slug=tra_slug,
            short_desc="Tiện lợi pha uống hằng ngày, thanh lọc cơ thể và hỗ trợ miễn dịch.",
            uses="Thanh nhiệt, tăng đề kháng",
            certifications=["GACP-WHO"],
            is_combo=False,
            default_batch_code="VCD-2026-012",
            sort_order=2,
        )
        db.add(tra)
        await db.flush()
        db.add(ProductVariant(ecom_product_id=tra.id, product_id=prod_map["VCD-TRA-30T"], pack_label="Hộp 30 túi",
                              weight_grams=90, retail_price=Decimal("180000"), compare_at_price=Decimal("210000")))
        await db.flush()

    combo_slug = "combo-qua-tang-nam-va-tra-van-chi-do"
    if not await db.scalar(select(EcomProduct.id).where(EcomProduct.slug == combo_slug)):
        v_nam_100 = await db.scalar(select(ProductVariant.id).where(ProductVariant.product_id == prod_map["VCD-SL-100G"]))
        v_tra_30 = await db.scalar(select(ProductVariant.id).where(ProductVariant.product_id == prod_map["VCD-TRA-30T"]))
        if v_nam_100 and v_tra_30:
            combo = EcomProduct(
                category_id=cat_map["COMBO"],
                name="Combo Quà Tặng Nấm 100g + Trà Vân Chi Đỏ",
                slug=combo_slug,
                short_desc="Combo tiết kiệm 12% cho người lớn tuổi và quà biếu sức khỏe.",
                uses="Quà biếu, tăng đề kháng",
                certifications=["GACP-WHO", "Pasteur"],
                is_combo=True,
                default_batch_code="VCD-2026-012",
                sort_order=3,
            )
            db.add(combo)
            await db.flush()
            db.add(ProductVariant(ecom_product_id=combo.id, product_id=prod_map["VCD-SL-100G"],
                                  pack_label="Combo Nấm 100g + Trà 30 túi", weight_grams=190,
                                  retail_price=Decimal("550000"), compare_at_price=Decimal("630000")))
            db.add_all([
                ComboItem(combo_product_id=combo.id, component_variant_id=v_nam_100, quantity=1),
                ComboItem(combo_product_id=combo.id, component_variant_id=v_tra_30, quantity=1),
            ])

    extra_items = [
        ("cao-chiet-long-van-chi-do", "CAO-VIEN", "Cao Chiết Lỏng Nấm Vân Chi Đỏ",
         "Chiết xuất đậm đặc giàu Cinnabarin, dễ hấp thu cho người cao tuổi.",
         "Hỗ trợ miễn dịch, phục hồi thể lực", ["GACP-WHO", "Pasteur"], 4,
         "VCD-CAO-250ML", "Chai 250ml", 250, Decimal("680000"), Decimal("750000")),
        ("vien-nang-beta-glucan-van-chi-do", "CAO-VIEN", "Viên Nang Beta-Glucan Vân Chi Đỏ",
         "Viên nang chuẩn hóa hàm lượng Beta-Glucan tiện mang theo.",
         "Tăng đề kháng, chống oxy hóa", ["GACP-WHO", "Pasteur"], 5,
         "VCD-VIEN-60V", "Hộp 60 viên", 120, Decimal("590000"), Decimal("650000")),
        ("bich-phoi-giong-van-chi-do-chuan", "PHOI-GIONG", "Bịch Phôi Giống Nấm Vân Chi Đỏ (HTX)",
         "Bịch phôi 50% lõi ngô + 50% mùn cưa cao su tiệt trùng 121°C chuẩn cho HTX.",
         "Nuôi trồng nhà nấm IoT, hợp tác bao tiêu", ["GACP-WHO", "AI Sạch mốc"], 6,
         "VCD-PHOI-2000", "Lô 100 bịch phôi", 120000, Decimal("1200000"), None),
    ]
    for slug, cat_code, name, short_desc, uses, certs, order, sku, label, wg, price, cmp_price in extra_items:
        if not await db.scalar(select(EcomProduct.id).where(EcomProduct.slug == slug)):
            ep = EcomProduct(
                category_id=cat_map[cat_code], name=name, slug=slug, short_desc=short_desc,
                uses=uses, certifications=certs, is_combo=False,
                default_batch_code="VCD-2026-012", sort_order=order,
            )
            db.add(ep)
            await db.flush()
            db.add(ProductVariant(ecom_product_id=ep.id, product_id=prod_map[sku], pack_label=label,
                                  weight_grams=wg, retail_price=price, compare_at_price=cmp_price))


async def main() -> None:
    async with SessionLocal() as db:
        await seed_roles(db)
        await seed_permissions(db)
        await seed_admin(db, settings.first_admin_email, settings.first_admin_password)
        if settings.seed_dev_users:
            await seed_dev_users(db, settings.dev_user_password)
        await seed_ecom_catalog(db)
        await db.commit()
    print("Seed xong.")


if __name__ == "__main__":
    asyncio.run(main())
