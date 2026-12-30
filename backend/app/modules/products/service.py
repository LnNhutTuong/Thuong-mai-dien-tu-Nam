from decimal import Decimal

from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ConflictError, NotFoundError, UnprocessableError
from app.modules.audit.service import write_audit
from app.modules.products.models import PackagingBom, PackagingBomItem, Product, ProductCategory
from app.modules.products.schemas import (
    CategoryIn,
    CategoryOut,
    PackagingBomIn,
    PackagingBomItemOut,
    PackagingBomOut,
    ProductIn,
    ProductOut,
    ProductType,
)
from app.modules.users.models import User


IN_USE_MESSAGE = (
    "{what} đang được sử dụng ở nơi khác (ví dụ sản phẩm/biến thể bán hàng của P1) nên không xóa được. "
    "Hãy bỏ chọn 'Đang sử dụng' (ngưng sử dụng) thay vì xóa."
)


def _snapshot(obj) -> dict:
    values = {c.name: getattr(obj, c.name) for c in obj.__table__.columns
              if c.name not in ("created_at", "updated_at")}
    # cột JSON của audit log không nhận Decimal (giá vốn, tồn tối thiểu)
    return {k: str(v) if isinstance(v, Decimal) else v for k, v in values.items()}


def _cat_out(c: ProductCategory, product_count: int) -> CategoryOut:
    return CategoryOut(id=c.id, code=c.code, name=c.name, description=c.description,
                       is_active=c.is_active, product_count=product_count)


def _prod_out(p: Product, category_name: str | None) -> ProductOut:
    return ProductOut(id=p.id, sku=p.sku, gtin=p.gtin, name=p.name, category_id=p.category_id,
                      category_name=category_name, unit=p.unit, spec=p.spec,
                      product_type=p.product_type, is_active=p.is_active, min_stock=p.min_stock)


# ---------------- Danh mục ----------------
async def _get_category(db: AsyncSession, category_id: int) -> ProductCategory:
    c = await db.get(ProductCategory, category_id)
    if not c:
        raise NotFoundError("Không tìm thấy danh mục")
    return c


async def _count_products(db: AsyncSession, category_id: int) -> int:
    return await db.scalar(select(func.count(Product.id)).where(Product.category_id == category_id)) or 0


async def list_categories(db: AsyncSession) -> list[CategoryOut]:
    counts = dict((await db.execute(
        select(Product.category_id, func.count(Product.id)).group_by(Product.category_id))).all())
    rows = (await db.scalars(select(ProductCategory).order_by(ProductCategory.code))).all()
    return [_cat_out(c, counts.get(c.id, 0)) for c in rows]


async def create_category(db: AsyncSession, actor: User, body: CategoryIn, ip: str | None) -> CategoryOut:
    c = ProductCategory(code=body.code.strip(), name=body.name.strip(),
                        description=body.description, is_active=body.is_active)
    db.add(c)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError(f"Mã danh mục đã tồn tại: {body.code}")
    await write_audit(db, user_id=actor.id, action="create_category", entity="product_category",
                      entity_id=str(c.id), after=_snapshot(c), ip=ip)
    await db.commit()
    return _cat_out(c, 0)


async def update_category(db: AsyncSession, actor: User, category_id: int, body: CategoryIn,
                          ip: str | None) -> CategoryOut:
    c = await _get_category(db, category_id)
    before = _snapshot(c)
    c.code, c.name, c.description, c.is_active = body.code.strip(), body.name.strip(), body.description, body.is_active
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError(f"Mã danh mục đã tồn tại: {body.code}")
    await write_audit(db, user_id=actor.id, action="update_category", entity="product_category",
                      entity_id=str(c.id), before=before, after=_snapshot(c), ip=ip)
    await db.commit()
    return _cat_out(c, await _count_products(db, c.id))


async def delete_category(db: AsyncSession, actor: User, category_id: int, ip: str | None) -> None:
    c = await _get_category(db, category_id)
    n = await _count_products(db, c.id)
    if n:
        raise ConflictError(f"Danh mục còn {n} hàng hóa, hãy chuyển hoặc xóa hàng hóa trước")
    before = _snapshot(c)
    await db.delete(c)
    try:
        await db.flush()
    except IntegrityError:
        # Bảng khác (ví dụ sản phẩm storefront của P1) đang trỏ tới danh mục này
        await db.rollback()
        raise ConflictError(IN_USE_MESSAGE.format(what="Danh mục"))
    await write_audit(db, user_id=actor.id, action="delete_category", entity="product_category",
                      entity_id=str(category_id), before=before, ip=ip)
    await db.commit()


# ---------------- Hàng hóa ----------------
async def _get_product(db: AsyncSession, product_id: int) -> Product:
    p = await db.get(Product, product_id)
    if not p:
        raise NotFoundError("Không tìm thấy hàng hóa")
    return p


async def list_products(db: AsyncSession, category_id: int | None, search: str | None) -> list[ProductOut]:
    q = select(Product, ProductCategory.name).outerjoin(ProductCategory, ProductCategory.id == Product.category_id)
    if category_id is not None:
        q = q.where(Product.category_id == category_id)
    if search and search.strip():
        like = f"%{search.strip()}%"
        q = q.where(or_(Product.sku.ilike(like), Product.name.ilike(like)))
    rows = (await db.execute(q.order_by(Product.sku))).all()
    return [_prod_out(p, cname) for p, cname in rows]


async def _category_name(db: AsyncSession, body: ProductIn) -> str | None:
    if body.category_id is None:
        if body.product_type == ProductType.finished_good:
            raise UnprocessableError("Thành phẩm phải chọn danh mục")
        return None
    c = await db.get(ProductCategory, body.category_id)
    if not c:
        raise UnprocessableError("Danh mục không tồn tại")
    return c.name


async def _flush_product(db: AsyncSession, body: ProductIn) -> None:
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Mã SKU hoặc GTIN đã tồn tại")


async def create_product(db: AsyncSession, actor: User, body: ProductIn, ip: str | None) -> ProductOut:
    cname = await _category_name(db, body)
    p = Product(sku=body.sku.strip(), gtin=body.gtin, name=body.name.strip(), category_id=body.category_id,
                unit=body.unit.strip(), spec=body.spec, product_type=body.product_type.value,
                is_active=body.is_active, min_stock=body.min_stock)
    db.add(p)
    await _flush_product(db, body)
    await write_audit(db, user_id=actor.id, action="create_product", entity="product",
                      entity_id=str(p.id), after=_snapshot(p), ip=ip)
    await db.commit()
    return _prod_out(p, cname)


async def update_product(db: AsyncSession, actor: User, product_id: int, body: ProductIn,
                         ip: str | None) -> ProductOut:
    p = await _get_product(db, product_id)
    cname = await _category_name(db, body)
    before = _snapshot(p)
    p.sku, p.gtin, p.name, p.category_id = body.sku.strip(), body.gtin, body.name.strip(), body.category_id
    p.unit, p.spec, p.is_active = body.unit.strip(), body.spec, body.is_active
    p.product_type = body.product_type.value
    if "min_stock" in body.model_fields_set:   # nơi gọi không gửi trường này thì giữ nguyên
        p.min_stock = body.min_stock
    await _flush_product(db, body)
    await write_audit(db, user_id=actor.id, action="update_product", entity="product",
                      entity_id=str(p.id), before=before, after=_snapshot(p), ip=ip)
    await db.commit()
    return _prod_out(p, cname)


async def delete_product(db: AsyncSession, actor: User, product_id: int, ip: str | None) -> None:
    p = await _get_product(db, product_id)
    before = _snapshot(p)
    await db.delete(p)
    try:
        await db.flush()
    except IntegrityError:
        # Bảng khác (ví dụ biến thể bán hàng của P1) đang trỏ tới hàng hóa này
        await db.rollback()
        raise ConflictError(IN_USE_MESSAGE.format(what="Hàng hóa"))
    await write_audit(db, user_id=actor.id, action="delete_product", entity="product",
                      entity_id=str(product_id), before=before, ip=ip)
    await db.commit()


# ---------------- BOM đóng gói ----------------
async def _bom_outs(db: AsyncSession, boms: list[PackagingBom]) -> list[PackagingBomOut]:
    if not boms:
        return []
    rows: dict[int, list[PackagingBomItemOut]] = {}
    for item, p in await db.execute(
        select(PackagingBomItem, Product)
        .join(Product, Product.id == PackagingBomItem.product_id)
        .where(PackagingBomItem.bom_id.in_([b.id for b in boms]))
        .order_by(PackagingBomItem.position)
    ):
        rows.setdefault(item.bom_id, []).append(PackagingBomItemOut(
            product_id=p.id, sku=p.sku, product_name=p.name, unit=p.unit, quantity=item.quantity))
    targets = {
        p.id: p for p in await db.scalars(select(Product).where(Product.id.in_([b.product_id for b in boms])))
    }
    return [
        PackagingBomOut(
            id=b.id, product_id=b.product_id, sku=targets[b.product_id].sku,
            product_name=targets[b.product_id].name, unit=targets[b.product_id].unit,
            base_quantity=b.base_quantity, items=rows.get(b.id, []),
        )
        for b in boms
    ]


async def list_packaging_boms(db: AsyncSession) -> list[PackagingBomOut]:
    boms = (
        await db.scalars(
            select(PackagingBom).join(Product, Product.id == PackagingBom.product_id).order_by(Product.sku)
        )
    ).all()
    return await _bom_outs(db, list(boms))


async def _validate_bom(db: AsyncSession, body: PackagingBomIn) -> None:
    ids = [body.product_id, *(item.product_id for item in body.items)]
    by_id = {p.id: p for p in await db.scalars(select(Product).where(Product.id.in_(ids)))}
    if any(i not in by_id or not by_id[i].is_active for i in ids):
        raise UnprocessableError("Hàng hóa không tồn tại hoặc đã ngưng sử dụng")
    if by_id[body.product_id].product_type != "finished_good":
        raise UnprocessableError("BOM đóng gói chỉ khai cho hàng loại Thành phẩm")
    wrong = [by_id[i.product_id].sku for i in body.items if by_id[i.product_id].product_type != "finished_packaging"]
    if wrong:
        raise UnprocessableError("BOM đóng gói chỉ nhận hàng loại Bao bì thành phẩm: " + ", ".join(wrong))


def _bom_snapshot(body: PackagingBomIn) -> dict:
    return body.model_dump(mode="json")


async def _write_bom_items(db: AsyncSession, bom_id: int, body: PackagingBomIn) -> None:
    for position, item in enumerate(body.items):
        db.add(PackagingBomItem(bom_id=bom_id, product_id=item.product_id, quantity=item.quantity, position=position))


async def save_packaging_bom(
    db: AsyncSession, actor: User, bom_id: int | None, body: PackagingBomIn, ip: str | None
) -> PackagingBomOut:
    bom = None
    before = None
    if bom_id is not None:
        bom = await db.scalar(select(PackagingBom).where(PackagingBom.id == bom_id).with_for_update())
        if not bom:
            raise NotFoundError("Không tìm thấy BOM đóng gói")
        before = (await _bom_outs(db, [bom]))[0].model_dump(mode="json")
    await _validate_bom(db, body)
    try:
        if bom is None:
            bom = PackagingBom(product_id=body.product_id, base_quantity=body.base_quantity)
            db.add(bom)
        else:
            bom.product_id, bom.base_quantity = body.product_id, body.base_quantity
            await db.execute(delete(PackagingBomItem).where(PackagingBomItem.bom_id == bom.id))
        await db.flush()
        await _write_bom_items(db, bom.id, body)
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Thành phẩm này đã có BOM đóng gói")
    await write_audit(db, user_id=actor.id, action="create_packaging_bom" if before is None else "update_packaging_bom",
                      entity="packaging_bom", entity_id=str(bom.id), before=before, after=_bom_snapshot(body), ip=ip)
    await db.commit()
    return (await _bom_outs(db, [bom]))[0]


async def delete_packaging_bom(db: AsyncSession, actor: User, bom_id: int, ip: str | None) -> None:
    bom = await db.scalar(select(PackagingBom).where(PackagingBom.id == bom_id).with_for_update())
    if not bom:
        raise NotFoundError("Không tìm thấy BOM đóng gói")
    before = (await _bom_outs(db, [bom]))[0].model_dump(mode="json")
    await db.execute(delete(PackagingBomItem).where(PackagingBomItem.bom_id == bom.id))
    await db.delete(bom)
    await db.flush()
    await write_audit(db, user_id=actor.id, action="delete_packaging_bom", entity="packaging_bom",
                      entity_id=str(bom_id), before=before, ip=ip)
    await db.commit()
