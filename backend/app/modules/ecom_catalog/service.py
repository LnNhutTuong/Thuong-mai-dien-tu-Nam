from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ConflictError, NotFoundError, UnprocessableError
from app.modules.audit.service import write_audit
from app.modules.batches.models import ProductionBatch
from app.modules.ecom_catalog.models import ComboItem, EcomProduct, ProductVariant
from app.modules.ecom_catalog.schemas import (
    B2bTierOut,
    ComboItemIn,
    ComboItemOut,
    EcomCategoryOut,
    EcomProductFilter,
    EcomProductIn,
    EcomProductOut,
    EcomProductUpdate,
    TraceabilityOut,
    VariantIn,
    VariantOut,
    VariantUpdate,
)
from app.modules.inventory.models import InventoryLot
from app.modules.iot_bridge.service import build_trace_url
from app.modules.products.models import Product, ProductCategory
from app.modules.users.models import User


def _snapshot(obj) -> dict:
    return {
        c.name: str(v) if isinstance((v := getattr(obj, c.name)), Decimal) else v
        for c in obj.__table__.columns
        if c.name not in ("created_at", "updated_at")
    }


def _tiers_to_json(tiers) -> list[dict]:
    return [
        {
            "min_qty": t.min_qty,
            "tier_1": str(t.tier_1),
            "tier_2": str(t.tier_2) if t.tier_2 is not None else None,
            "tier_3": str(t.tier_3) if t.tier_3 is not None else None,
        }
        for t in tiers
    ]


def _variant_out(v: ProductVariant, sku_row: Product) -> VariantOut:
    return VariantOut(
        id=v.id,
        ecom_product_id=v.ecom_product_id,
        product_id=v.product_id,
        sku=sku_row.sku,
        gtin=sku_row.gtin,
        unit=sku_row.unit,
        pack_label=v.pack_label,
        weight_grams=v.weight_grams,
        retail_price=v.retail_price,
        compare_at_price=v.compare_at_price,
        b2b_tiers=[B2bTierOut(**t) for t in (v.b2b_tiers or [])],
        is_active=v.is_active,
    )


async def _get_ecom_product(db: AsyncSession, ecom_product_id: int) -> EcomProduct:
    ep = await db.get(EcomProduct, ecom_product_id)
    if not ep:
        raise NotFoundError("Không tìm thấy sản phẩm TMĐT")
    return ep


async def _get_variant(db: AsyncSession, variant_id: int) -> ProductVariant:
    v = await db.get(ProductVariant, variant_id)
    if not v:
        raise NotFoundError("Không tìm thấy biến thể sản phẩm")
    return v


async def _ensure_category(db: AsyncSession, category_id: int) -> ProductCategory:
    cat = await db.get(ProductCategory, category_id)
    if not cat:
        raise UnprocessableError("Danh mục không tồn tại")
    return cat


async def _ensure_sku_product(db: AsyncSession, product_id: int) -> Product:
    prod = await db.get(Product, product_id)
    if not prod:
        raise UnprocessableError("SKU hàng hóa không tồn tại trong kho")
    return prod


async def _load_variants_map(
    db: AsyncSession, ecom_product_ids: list[int], active_only: bool = False
) -> dict[int, list[VariantOut]]:
    if not ecom_product_ids:
        return {}
    stmt = (
        select(ProductVariant, Product)
        .join(Product, Product.id == ProductVariant.product_id)
        .where(ProductVariant.ecom_product_id.in_(ecom_product_ids))
        .order_by(ProductVariant.weight_grams, ProductVariant.id)
    )
    if active_only:
        stmt = stmt.where(ProductVariant.is_active.is_(True), Product.is_active.is_(True))
    rows = (await db.execute(stmt)).all()
    result: dict[int, list[VariantOut]] = {}
    for v, sku_row in rows:
        result.setdefault(v.ecom_product_id, []).append(_variant_out(v, sku_row))
    return result


async def _load_combo_items_map(
    db: AsyncSession, ecom_product_ids: list[int]
) -> dict[int, list[ComboItemOut]]:
    if not ecom_product_ids:
        return {}
    stmt = (
        select(ComboItem, ProductVariant, Product)
        .join(ProductVariant, ProductVariant.id == ComboItem.component_variant_id)
        .join(Product, Product.id == ProductVariant.product_id)
        .where(ComboItem.combo_product_id.in_(ecom_product_ids))
        .order_by(ComboItem.id)
    )
    rows = (await db.execute(stmt)).all()
    result: dict[int, list[ComboItemOut]] = {}
    for ci, v, sku_row in rows:
        result.setdefault(ci.combo_product_id, []).append(
            ComboItemOut(
                id=ci.id,
                combo_product_id=ci.combo_product_id,
                component_variant_id=ci.component_variant_id,
                component_sku=sku_row.sku,
                component_name=sku_row.name,
                pack_label=v.pack_label,
                quantity=ci.quantity,
            )
        )
    return result


def _build_product_out(
    ep: EcomProduct,
    cat: ProductCategory,
    variants: list[VariantOut],
    combo_items: list[ComboItemOut],
) -> EcomProductOut:
    return EcomProductOut(
        id=ep.id,
        category_id=ep.category_id,
        category_code=cat.code,
        category_name=cat.name,
        name=ep.name,
        slug=ep.slug,
        short_desc=ep.short_desc,
        description=ep.description,
        uses=ep.uses,
        usage_guide=ep.usage_guide,
        certifications=ep.certifications or [],
        images=ep.images or [],
        is_combo=ep.is_combo,
        default_batch_code=ep.default_batch_code,
        seo_title=ep.seo_title,
        seo_desc=ep.seo_desc,
        sort_order=ep.sort_order,
        is_published=ep.is_published,
        variants=variants,
        combo_items=combo_items,
    )


async def _hydrate_products(
    db: AsyncSession, rows: list[tuple[EcomProduct, ProductCategory]], active_variants_only: bool = False
) -> list[EcomProductOut]:
    ids = [ep.id for ep, _ in rows]
    variants_map = await _load_variants_map(db, ids, active_only=active_variants_only)
    combo_ids = [ep.id for ep, _ in rows if ep.is_combo]
    combos_map = await _load_combo_items_map(db, combo_ids)
    return [
        _build_product_out(ep, cat, variants_map.get(ep.id, []), combos_map.get(ep.id, []))
        for ep, cat in rows
    ]


# ---------------- T02.2: Admin CRUD Sản phẩm TMĐT ----------------
async def list_admin_products(
    db: AsyncSession, category_id: int | None = None, search: str | None = None
) -> list[EcomProductOut]:
    stmt = (
        select(EcomProduct, ProductCategory)
        .join(ProductCategory, ProductCategory.id == EcomProduct.category_id)
        .order_by(EcomProduct.sort_order, EcomProduct.id.desc())
    )
    if category_id is not None:
        stmt = stmt.where(EcomProduct.category_id == category_id)
    if search and search.strip():
        q = f"%{search.strip()}%"
        stmt = stmt.where(EcomProduct.name.ilike(q) | EcomProduct.slug.ilike(q))
    rows = (await db.execute(stmt)).all()
    return await _hydrate_products(db, rows, active_variants_only=False)


async def create_ecom_product(
    db: AsyncSession, actor: User, body: EcomProductIn, ip: str | None
) -> EcomProductOut:
    cat = await _ensure_category(db, body.category_id)
    ep = EcomProduct(
        category_id=body.category_id,
        name=body.name.strip(),
        slug=body.slug,
        short_desc=body.short_desc,
        description=body.description,
        uses=body.uses,
        usage_guide=body.usage_guide,
        certifications=body.certifications,
        images=body.images,
        is_combo=body.is_combo,
        default_batch_code=body.default_batch_code,
        seo_title=body.seo_title,
        seo_desc=body.seo_desc,
        sort_order=body.sort_order,
        is_published=body.is_published,
    )
    db.add(ep)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError(f"Slug sản phẩm đã tồn tại: {body.slug}")
    await write_audit(
        db, user_id=actor.id, action="create_ecom_product", entity="ecom_product",
        entity_id=str(ep.id), after=_snapshot(ep), ip=ip,
    )
    await db.commit()
    return _build_product_out(ep, cat, [], [])


async def update_ecom_product(
    db: AsyncSession, actor: User, ecom_product_id: int, body: EcomProductUpdate, ip: str | None
) -> EcomProductOut:
    ep = await _get_ecom_product(db, ecom_product_id)
    before = _snapshot(ep)
    data = body.model_dump(exclude_unset=True)
    if "category_id" in data:
        await _ensure_category(db, data["category_id"])
    for field, val in data.items():
        setattr(ep, field, val.strip() if isinstance(val, str) and field == "name" else val)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError(f"Slug sản phẩm đã tồn tại: {ep.slug}")
    await write_audit(
        db, user_id=actor.id, action="update_ecom_product", entity="ecom_product",
        entity_id=str(ep.id), before=before, after=_snapshot(ep), ip=ip,
    )
    await db.commit()
    cat = await db.get(ProductCategory, ep.category_id)
    return (await _hydrate_products(db, [(ep, cat)], active_variants_only=False))[0]


async def delete_ecom_product(
    db: AsyncSession, actor: User, ecom_product_id: int, ip: str | None
) -> None:
    ep = await _get_ecom_product(db, ecom_product_id)
    before = _snapshot(ep)
    await db.delete(ep)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Sản phẩm đang được tham chiếu ở đơn hàng hoặc combo nên không thể xóa")
    await write_audit(
        db, user_id=actor.id, action="delete_ecom_product", entity="ecom_product",
        entity_id=str(ecom_product_id), before=before, ip=ip,
    )
    await db.commit()


# ---------------- T02.3: Admin Quản lý Biến thể & Combo ----------------
async def create_variant(
    db: AsyncSession, actor: User, ecom_product_id: int, body: VariantIn, ip: str | None
) -> VariantOut:
    await _get_ecom_product(db, ecom_product_id)
    sku_row = await _ensure_sku_product(db, body.product_id)
    v = ProductVariant(
        ecom_product_id=ecom_product_id,
        product_id=body.product_id,
        pack_label=body.pack_label.strip(),
        weight_grams=body.weight_grams,
        retail_price=body.retail_price,
        compare_at_price=body.compare_at_price,
        b2b_tiers=_tiers_to_json(body.b2b_tiers),
        is_active=body.is_active,
    )
    db.add(v)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError(f"Quy cách '{body.pack_label}' đã tồn tại trên sản phẩm này")
    await write_audit(
        db, user_id=actor.id, action="create_product_variant", entity="product_variant",
        entity_id=str(v.id), after=_snapshot(v), ip=ip,
    )
    await db.commit()
    return _variant_out(v, sku_row)


async def update_variant(
    db: AsyncSession, actor: User, variant_id: int, body: VariantUpdate, ip: str | None
) -> VariantOut:
    v = await _get_variant(db, variant_id)
    before = _snapshot(v)
    data = body.model_dump(exclude_unset=True)
    if "product_id" in data:
        await _ensure_sku_product(db, data["product_id"])
    if "b2b_tiers" in data:
        v.b2b_tiers = _tiers_to_json(body.b2b_tiers or [])
        del data["b2b_tiers"]
    for field, val in data.items():
        setattr(v, field, val.strip() if isinstance(val, str) and field == "pack_label" else val)
    if v.compare_at_price is not None and v.compare_at_price < v.retail_price:
        raise UnprocessableError("Giá gốc (compare_at_price) phải lớn hơn hoặc bằng giá bán lẻ")
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError(f"Quy cách '{v.pack_label}' đã tồn tại trên sản phẩm này")
    await write_audit(
        db, user_id=actor.id, action="update_product_variant", entity="product_variant",
        entity_id=str(v.id), before=before, after=_snapshot(v), ip=ip,
    )
    await db.commit()
    sku_row = await db.get(Product, v.product_id)
    return _variant_out(v, sku_row)


async def delete_variant(db: AsyncSession, actor: User, variant_id: int, ip: str | None) -> None:
    v = await _get_variant(db, variant_id)
    before = _snapshot(v)
    await db.delete(v)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Biến thể đang được dùng trong Combo hoặc đơn hàng nên không xóa được")
    await write_audit(
        db, user_id=actor.id, action="delete_product_variant", entity="product_variant",
        entity_id=str(variant_id), before=before, ip=ip,
    )
    await db.commit()


async def add_combo_item(
    db: AsyncSession, actor: User, combo_product_id: int, body: ComboItemIn, ip: str | None
) -> ComboItemOut:
    ep = await _get_ecom_product(db, combo_product_id)
    if not ep.is_combo:
        raise UnprocessableError("Chỉ sản phẩm đánh dấu Combo mới được thêm thành phần")
    variant = await _get_variant(db, body.component_variant_id)
    if variant.ecom_product_id == combo_product_id:
        raise UnprocessableError("Không thể thêm biến thể của chính Combo vào làm thành phần")
    ci = ComboItem(
        combo_product_id=combo_product_id,
        component_variant_id=body.component_variant_id,
        quantity=body.quantity,
    )
    db.add(ci)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Biến thể thành phần này đã có trong Combo")
    await write_audit(
        db, user_id=actor.id, action="add_combo_item", entity="combo_item",
        entity_id=str(ci.id), after=_snapshot(ci), ip=ip,
    )
    await db.commit()
    sku_row = await db.get(Product, variant.product_id)
    return ComboItemOut(
        id=ci.id,
        combo_product_id=ci.combo_product_id,
        component_variant_id=ci.component_variant_id,
        component_sku=sku_row.sku,
        component_name=sku_row.name,
        pack_label=variant.pack_label,
        quantity=ci.quantity,
    )


async def remove_combo_item(
    db: AsyncSession, actor: User, combo_product_id: int, item_id: int, ip: str | None
) -> None:
    ci = await db.get(ComboItem, item_id)
    if not ci or ci.combo_product_id != combo_product_id:
        raise NotFoundError("Không tìm thấy thành phần Combo")
    before = _snapshot(ci)
    await db.delete(ci)
    await write_audit(
        db, user_id=actor.id, action="remove_combo_item", entity="combo_item",
        entity_id=str(item_id), before=before, ip=ip,
    )
    await db.commit()


# ---------------- T02.4: Public Storefront Lọc Đa Tiêu Chí ----------------
async def list_public_categories(db: AsyncSession) -> list[EcomCategoryOut]:
    counts = dict(
        (
            await db.execute(
                select(EcomProduct.category_id, func.count(EcomProduct.id))
                .where(EcomProduct.is_published.is_(True))
                .group_by(EcomProduct.category_id)
            )
        ).all()
    )
    cats = (
        await db.scalars(
            select(ProductCategory)
            .where(ProductCategory.is_active.is_(True))
            .order_by(ProductCategory.code)
        )
    ).all()
    return [
        EcomCategoryOut(
            id=c.id,
            code=c.code,
            name=c.name,
            description=c.description,
            product_count=counts.get(c.id, 0),
        )
        for c in cats
    ]


def _matches_public_filters(item: EcomProductOut, f: EcomProductFilter) -> bool:
    if f.certification:
        cert_q = f.certification.strip().lower()
        if not any(cert_q in c.lower() for c in item.certifications):
            return False
    if f.in_stock_only and not item.variants:
        return False
    if f.weight_grams is not None and not any(v.weight_grams == f.weight_grams for v in item.variants):
        return False
    if f.min_price is not None and not any(v.retail_price >= f.min_price for v in item.variants):
        return False
    if f.max_price is not None and not any(v.retail_price <= f.max_price for v in item.variants):
        return False
    if f.search and f.search.strip():
        q = f.search.strip().lower()
        haystacks = [item.name, item.short_desc or "", item.uses or "", *[v.sku for v in item.variants]]
        if not any(q in h.lower() for h in haystacks):
            return False
    return True


async def list_public_products(db: AsyncSession, filters: EcomProductFilter) -> list[EcomProductOut]:
    stmt = (
        select(EcomProduct, ProductCategory)
        .join(ProductCategory, ProductCategory.id == EcomProduct.category_id)
        .where(EcomProduct.is_published.is_(True), ProductCategory.is_active.is_(True))
        .order_by(EcomProduct.sort_order, EcomProduct.id)
    )
    if filters.category_id is not None:
        stmt = stmt.where(EcomProduct.category_id == filters.category_id)
    if filters.category_code and filters.category_code.strip():
        stmt = stmt.where(ProductCategory.code == filters.category_code.strip())
    if filters.uses and filters.uses.strip():
        stmt = stmt.where(EcomProduct.uses.ilike(f"%{filters.uses.strip()}%"))
    rows = (await db.execute(stmt)).all()
    items = await _hydrate_products(db, rows, active_variants_only=True)
    return [item for item in items if _matches_public_filters(item, filters)]


async def get_public_product_by_slug(db: AsyncSession, slug: str) -> EcomProductOut:
    stmt = (
        select(EcomProduct, ProductCategory)
        .join(ProductCategory, ProductCategory.id == EcomProduct.category_id)
        .where(
            EcomProduct.slug == slug.strip().lower(),
            EcomProduct.is_published.is_(True),
            ProductCategory.is_active.is_(True),
        )
    )
    row = (await db.execute(stmt)).first()
    if not row:
        raise NotFoundError("Không tìm thấy sản phẩm")
    item = (await _hydrate_products(db, [row], active_variants_only=True))[0]
    item.traceability = await _resolve_traceability(db, item)
    return item


# ---------------- T05.5: Gắn lô FEFO + URL TXNG vào Chi tiết SP ----------------
async def _resolve_traceability(db: AsyncSession, item: EcomProductOut) -> TraceabilityOut | None:
    """Chọn lô còn tồn khả dụng có HSD gần nhất (FEFO). Không có -> dùng default_batch_code (nếu có)."""
    product_ids = {v.product_id for v in item.variants}
    if item.combo_items:  # Combo: tồn nằm ở các SKU thành phần
        comp_ids = [c.component_variant_id for c in item.combo_items]
        product_ids |= set(
            (await db.scalars(select(ProductVariant.product_id).where(ProductVariant.id.in_(comp_ids)))).all()
        )

    if product_ids:
        today = datetime.now(UTC).date()
        available = InventoryLot.quantity_on_hand - InventoryLot.reserved_quantity
        usable = (
            InventoryLot.product_id.in_(product_ids),
            available > 0,
            or_(InventoryLot.expiry_date.is_(None), InventoryLot.expiry_date >= today),
        )
        fefo = (
            await db.execute(
                select(InventoryLot, ProductionBatch.batch_code)
                .join(ProductionBatch, ProductionBatch.id == InventoryLot.production_batch_id)
                .where(*usable)
                .order_by(InventoryLot.expiry_date.asc().nulls_last(), InventoryLot.received_date, InventoryLot.id)
                .limit(1)
            )
        ).first()
        if fefo:
            lot, batch_code = fefo
            total = await db.scalar(select(func.coalesce(func.sum(available), 0)).where(*usable))
            return TraceabilityOut(
                batch_code=batch_code, source="fefo", lot_code=lot.lot_code, expiry_date=lot.expiry_date,
                available_quantity=Decimal(str(total)), trace_url=build_trace_url(batch_code),
            )

    if item.default_batch_code:
        return TraceabilityOut(
            batch_code=item.default_batch_code, source="default", trace_url=build_trace_url(item.default_batch_code)
        )
    return None
