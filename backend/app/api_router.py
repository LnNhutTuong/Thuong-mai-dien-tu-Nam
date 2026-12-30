"""Gom router của các module. Thêm module mới thì thêm 1 dòng include_router."""
from fastapi import APIRouter, Depends

from app.modules.attendance.router import router as attendance_router
from app.modules.audit.router import router as audit_router
from app.modules.auth.router import router as auth_router
from app.modules.batches.router import router as batches_router
from app.modules.cart.router import router as cart_router
from app.modules.climate.router import router as climate_router
from app.modules.customers.router import router as customers_router
from app.modules.dashboard.router import router as dashboard_router
from app.modules.ecom_catalog.router import router as ecom_catalog_router
from app.modules.farm_tasks.router import router as farm_tasks_router
from app.modules.hr.router import router as hr_router
from app.modules.inventory.router import router as inventory_router
from app.modules.iot_bridge.router import router as iot_bridge_router
from app.modules.orders.router import router as orders_router
from app.modules.orders.issue_note import guard_carrier_shipment
from app.modules.payments.router import router as payments_router
from app.modules.products.router import router as products_router
from app.modules.shipping.router import router as shipping_router
from app.modules.trace_bridge.router import router as trace_bridge_router
from app.modules.users.router import router as users_router
from app.modules.warehouses.router import router as warehouses_router

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(attendance_router)
api_router.include_router(audit_router)
api_router.include_router(auth_router)
api_router.include_router(batches_router)
api_router.include_router(cart_router)
api_router.include_router(climate_router)
api_router.include_router(customers_router)
api_router.include_router(dashboard_router)
api_router.include_router(ecom_catalog_router)
api_router.include_router(farm_tasks_router)
api_router.include_router(hr_router)
api_router.include_router(inventory_router)
api_router.include_router(iot_bridge_router)
api_router.include_router(orders_router)
api_router.include_router(payments_router)
# tạo vận đơn 3PL cũng là xuất kho: gắn chốt quét mã FR-10 ở đây
api_router.include_router(shipping_router, dependencies=[Depends(guard_carrier_shipment)])
api_router.include_router(trace_bridge_router)
api_router.include_router(users_router)
api_router.include_router(warehouses_router)
api_router.include_router(products_router)


@api_router.get("/health", tags=["system"])
async def health():
    return {"status": "ok", "service": "mgai-erp"}
