from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ConflictError, NotFoundError, UnprocessableError
from app.modules.audit.service import write_audit
from app.modules.batches.models import SubstrateFormula, SubstrateFormulaItem
from app.modules.batches.schemas import FormulaProductOut, SubstrateFormulaIn, SubstrateFormulaOut
from app.modules.products.models import Product
from app.modules.users.models import User


def _snapshot(formula: SubstrateFormula, items: list[SubstrateFormulaItem]) -> dict:
    return {
        "id": formula.id,
        "name": formula.name,
        "base_bag_count": formula.base_bag_count,
        "items": [
            {"product_id": item.product_id, "quantity": str(item.quantity), "position": item.position}
            for item in items
        ],
    }


async def _formula_items(db: AsyncSession, formula_id: int) -> list[tuple[SubstrateFormulaItem, Product]]:
    rows = await db.execute(
        select(SubstrateFormulaItem, Product)
        .join(Product, Product.id == SubstrateFormulaItem.product_id)
        .where(SubstrateFormulaItem.formula_id == formula_id)
        .order_by(SubstrateFormulaItem.position)
    )
    return list(rows.all())


def _formula_out(
    formula: SubstrateFormula, rows: list[tuple[SubstrateFormulaItem, Product]]
) -> SubstrateFormulaOut:
    return SubstrateFormulaOut(
        id=formula.id,
        name=formula.name,
        base_bag_count=formula.base_bag_count,
        items=[
            {
                "id": item.id,
                "product_id": product.id,
                "sku": product.sku,
                "product_name": product.name,
                "unit": product.unit,
                "quantity": item.quantity,
                "position": item.position,
            }
            for item, product in rows
        ],
    )


async def _get_formula(db: AsyncSession, formula_id: int) -> SubstrateFormula:
    formula = await db.get(SubstrateFormula, formula_id)
    if not formula:
        raise NotFoundError("Không tìm thấy công thức BOM")
    return formula


async def _validate_products(db: AsyncSession, body: SubstrateFormulaIn) -> None:
    products = (
        await db.scalars(select(Product).where(Product.id.in_([item.product_id for item in body.items])))
    ).all()
    by_id = {product.id: product for product in products}
    missing_ids = [item.product_id for item in body.items if item.product_id not in by_id]
    if missing_ids:
        raise UnprocessableError(f"Không tìm thấy hàng hóa ID: {', '.join(map(str, missing_ids))}")
    inactive = [product.sku for product in products if not product.is_active]
    if inactive:
        raise UnprocessableError(f"Hàng hóa đã ngưng sử dụng: {', '.join(inactive)}")
    invalid_types = [
        product.sku for product in products
        if product.product_type not in ("substrate_material", "spawn_supply")
    ]
    if invalid_types:
        raise UnprocessableError(
            "Công thức phôi chỉ nhận nguyên liệu cơ chất và vật tư phôi: " + ", ".join(invalid_types)
        )


async def list_formulas(db: AsyncSession) -> list[SubstrateFormulaOut]:
    formulas = (
        await db.scalars(select(SubstrateFormula).order_by(SubstrateFormula.name, SubstrateFormula.id))
    ).all()
    results: list[SubstrateFormulaOut] = []
    for formula in formulas:
        results.append(_formula_out(formula, await _formula_items(db, formula.id)))
    return results


async def list_formula_products(db: AsyncSession) -> list[FormulaProductOut]:
    products = (
        await db.scalars(
            select(Product)
            .where(
                Product.is_active.is_(True),
                Product.product_type.in_(("substrate_material", "spawn_supply")),
            )
            .order_by(Product.sku)
        )
    ).all()
    return [
        FormulaProductOut(id=p.id, sku=p.sku, name=p.name, unit=p.unit, product_type=p.product_type)
        for p in products
    ]


async def get_formula(db: AsyncSession, formula_id: int) -> SubstrateFormulaOut:
    formula = await _get_formula(db, formula_id)
    return _formula_out(formula, await _formula_items(db, formula.id))


async def create_formula(
    db: AsyncSession, actor: User, body: SubstrateFormulaIn, ip: str | None
) -> SubstrateFormulaOut:
    await _validate_products(db, body)
    formula = SubstrateFormula(name=body.name.strip(), base_bag_count=body.base_bag_count)
    db.add(formula)
    try:
        await db.flush()
        for position, item in enumerate(body.items):
            db.add(SubstrateFormulaItem(
                formula_id=formula.id,
                product_id=item.product_id,
                quantity=item.quantity,
                position=position,
            ))
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Không thể tạo công thức BOM do dữ liệu liên quan bị trùng hoặc thay đổi")
    rows = await _formula_items(db, formula.id)
    await write_audit(
        db, user_id=actor.id, action="create_substrate_formula", entity="substrate_formula",
        entity_id=str(formula.id), after=_snapshot(formula, [item for item, _ in rows]), ip=ip,
    )
    await db.commit()
    return _formula_out(formula, rows)


async def update_formula(
    db: AsyncSession, actor: User, formula_id: int, body: SubstrateFormulaIn, ip: str | None
) -> SubstrateFormulaOut:
    formula = await _get_formula(db, formula_id)
    before_rows = await _formula_items(db, formula.id)
    before = _snapshot(formula, [item for item, _ in before_rows])
    await _validate_products(db, body)
    formula.name = body.name.strip()
    formula.base_bag_count = body.base_bag_count
    try:
        await db.execute(delete(SubstrateFormulaItem).where(SubstrateFormulaItem.formula_id == formula.id))
        for position, item in enumerate(body.items):
            db.add(SubstrateFormulaItem(
                formula_id=formula.id,
                product_id=item.product_id,
                quantity=item.quantity,
                position=position,
            ))
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Không thể cập nhật công thức BOM do dữ liệu liên quan bị thay đổi")
    rows = await _formula_items(db, formula.id)
    await write_audit(
        db, user_id=actor.id, action="update_substrate_formula", entity="substrate_formula",
        entity_id=str(formula.id), before=before,
        after=_snapshot(formula, [item for item, _ in rows]), ip=ip,
    )
    await db.commit()
    return _formula_out(formula, rows)


async def delete_formula(db: AsyncSession, actor: User, formula_id: int, ip: str | None) -> None:
    formula = await _get_formula(db, formula_id)
    rows = await _formula_items(db, formula.id)
    before = _snapshot(formula, [item for item, _ in rows])
    await db.execute(delete(SubstrateFormulaItem).where(SubstrateFormulaItem.formula_id == formula.id))
    await db.delete(formula)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ConflictError("Công thức đang được Lô sản xuất sử dụng nên không thể xóa")
    await write_audit(
        db, user_id=actor.id, action="delete_substrate_formula", entity="substrate_formula",
        entity_id=str(formula_id), before=before, ip=ip,
    )
    await db.commit()
