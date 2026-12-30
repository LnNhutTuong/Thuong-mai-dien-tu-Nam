"""Import mọi model để Alembic và create_all nhìn thấy. Thêm module mới thì thêm 1 dòng ở đây."""
from app.core.base import Base
from app.modules.attendance.models import AttendanceRecord, AttendanceSetting, ShiftAssignment
from app.modules.audit.models import AuditLog
from app.modules.auth.models import AuthThrottle, RevokedToken
from app.modules.batches.models import (
    ProductionBatch,
    ProductionBatchDiscard,
    ProductionBatchDryingRun,
    ProductionBatchHarvest,
    ProductionBatchItem,
    ProductionBatchStageLog,
    SubstrateFormula,
    SubstrateFormulaItem,
)
from app.modules.cart.models import CartItem, InventoryReservation
from app.modules.climate.models import ClimateSync, StageClimateTarget
from app.modules.customers.models import Customer, CustomerAddress, LoyaltyTransaction
from app.modules.ecom_catalog.models import ComboItem, EcomProduct, ProductVariant
from app.modules.farm_tasks.models import FarmTask
from app.modules.hr.models import Employee, EmployeeCertificate
from app.modules.inventory.models import InventoryLot, LotCarton, StockMovement
from app.modules.iot_bridge.models import IotBatchSnapshot
from app.modules.orders.models import Order, OrderIssueNote, OrderItem, OrderLotAllocation
from app.modules.payments.models import PaymentTransaction
from app.modules.products.models import PackagingBom, PackagingBomItem, Product, ProductCategory
from app.modules.trace_bridge.models import BatchTraceSync
from app.modules.users.models import Role, RolePermission, User
from app.modules.warehouses.models import Bin, Warehouse

__all__ = [
    "Base",
    "ClimateSync",
    "StageClimateTarget",
    "AuditLog",
    "AuthThrottle",
    "RevokedToken",
    "SubstrateFormula",
    "SubstrateFormulaItem",
    "ProductionBatch",
    "ProductionBatchDryingRun",
    "ProductionBatchHarvest",
    "ProductionBatchDiscard",
    "ProductionBatchItem",
    "ProductionBatchStageLog",
    "Role",
    "RolePermission",
    "User",
    "Warehouse",
    "Bin",
    "Product",
    "ProductCategory",
    "EcomProduct",
    "ProductVariant",
    "ComboItem",
    "InventoryLot", "LotCarton",
    "Employee", "EmployeeCertificate",
    "FarmTask",
    "AttendanceRecord", "AttendanceSetting", "ShiftAssignment",
    "StockMovement",
    "IotBatchSnapshot",
    "BatchTraceSync",
    "Order",
    "OrderItem",
    "OrderLotAllocation",
    "PaymentTransaction",
    "CartItem",
    "InventoryReservation",
    "Customer",
    "CustomerAddress",
    "LoyaltyTransaction",
]
