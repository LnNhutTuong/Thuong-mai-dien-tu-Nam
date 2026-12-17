from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.request import client_ip
from app.modules.auth.deps import require_permission
from app.modules.products import service
from app.modules.products.schemas import CategoryIn, CategoryOut, ProductIn, ProductOut
from app.modules.users.models import User

router = APIRouter(tags=["products"])
M = "warehouse"  # tạm dùng module quyền "Kho WMS" cho danh mục hàng hóa (chờ mentor xác nhận)


@router.get("/product-categories", response_model=list[CategoryOut])
async def list_categories(_: User = Depends(require_permission(M, "view")), db: AsyncSession = Depends(get_db)):
    return await service.list_categories(db)


@router.post("/product-categories", response_model=CategoryOut, status_code=201)
async def create_category(body: CategoryIn, request: Request,
                          actor: User = Depends(require_permission(M, "create")),
                          db: AsyncSession = Depends(get_db)):
    return await service.create_category(db, actor, body, client_ip(request))


@router.put("/product-categories/{category_id}", response_model=CategoryOut)
async def update_category(category_id: int, body: CategoryIn, request: Request,
                          actor: User = Depends(require_permission(M, "update")),
                          db: AsyncSession = Depends(get_db)):
    return await service.update_category(db, actor, category_id, body, client_ip(request))


@router.delete("/product-categories/{category_id}", status_code=204)
async def delete_category(category_id: int, request: Request,
                          actor: User = Depends(require_permission(M, "delete")),
                          db: AsyncSession = Depends(get_db)):
    await service.delete_category(db, actor, category_id, client_ip(request))


@router.get("/products", response_model=list[ProductOut])
async def list_products(category_id: int | None = None, search: str | None = None,
                        _: User = Depends(require_permission(M, "view")), db: AsyncSession = Depends(get_db)):
    return await service.list_products(db, category_id, search)


@router.post("/products", response_model=ProductOut, status_code=201)
async def create_product(body: ProductIn, request: Request,
                         actor: User = Depends(require_permission(M, "create")),
                         db: AsyncSession = Depends(get_db)):
    return await service.create_product(db, actor, body, client_ip(request))


@router.put("/products/{product_id}", response_model=ProductOut)
async def update_product(product_id: int, body: ProductIn, request: Request,
                         actor: User = Depends(require_permission(M, "update")),
                         db: AsyncSession = Depends(get_db)):
    return await service.update_product(db, actor, product_id, body, client_ip(request))


@router.delete("/products/{product_id}", status_code=204)
async def delete_product(product_id: int, request: Request,
                         actor: User = Depends(require_permission(M, "delete")),
                         db: AsyncSession = Depends(get_db)):
    await service.delete_product(db, actor, product_id, client_ip(request))
