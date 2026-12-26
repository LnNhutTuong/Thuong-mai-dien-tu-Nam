"""ecom_orders_and_payment_transactions

Revision ID: 0013
Revises: 0012
Create Date: 2026-12-26 12:25:00.000000
"""
from alembic import op
import sqlalchemy as sa


revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. Mở rộng bảng orders cho Storefront TMĐT (B2C/B2B, Guest/Customer, Thanh toán đa kênh)
    op.alter_column("orders", "created_by_id", existing_type=sa.Integer(), nullable=True)
    op.add_column("orders", sa.Column("channel", sa.String(length=20), server_default="b2c", nullable=False))
    op.add_column("orders", sa.Column("source", sa.String(length=20), server_default="erp", nullable=False))
    op.add_column("orders", sa.Column("session_id", sa.String(length=64), nullable=True))
    op.add_column("orders", sa.Column("customer_id", sa.Integer(), nullable=True))
    op.add_column("orders", sa.Column("customer_email", sa.String(length=255), nullable=True))
    op.add_column("orders", sa.Column("subtotal_amount", sa.Numeric(precision=18, scale=2), server_default="0", nullable=False))
    op.add_column("orders", sa.Column("shipping_fee", sa.Numeric(precision=18, scale=2), server_default="0", nullable=False))
    op.add_column("orders", sa.Column("discount_amount", sa.Numeric(precision=18, scale=2), server_default="0", nullable=False))
    op.add_column("orders", sa.Column("payment_method", sa.String(length=20), server_default="cod", nullable=False))
    op.add_column("orders", sa.Column("payment_status", sa.String(length=20), server_default="unpaid", nullable=False))
    op.add_column("orders", sa.Column("paid_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("orders", sa.Column("reservation_token", sa.String(length=64), nullable=True))
    op.create_foreign_key(
        "orders_customer_id_fkey", "orders", "users", ["customer_id"], ["id"], ondelete="SET NULL"
    )
    op.create_index(op.f("ix_orders_channel"), "orders", ["channel"], unique=False)
    op.create_index(op.f("ix_orders_source"), "orders", ["source"], unique=False)
    op.create_index(op.f("ix_orders_session_id"), "orders", ["session_id"], unique=False)
    op.create_index(op.f("ix_orders_customer_id"), "orders", ["customer_id"], unique=False)
    op.create_index(op.f("ix_orders_payment_method"), "orders", ["payment_method"], unique=False)
    op.create_index(op.f("ix_orders_payment_status"), "orders", ["payment_status"], unique=False)
    op.create_index(op.f("ix_orders_reservation_token"), "orders", ["reservation_token"], unique=False)

    # Đồng bộ subtotal_amount = total_amount và channel = order_type cho các đơn cũ (nếu có)
    op.execute("UPDATE orders SET subtotal_amount = total_amount, channel = order_type")

    # 2. Mở rộng order_items (variant_id, batch_id FEFO, batch_code; bỏ unique (order_id, product_id) cho đơn Combo)
    op.drop_constraint("order_items_order_id_product_id_key", "order_items", type_="unique")
    op.add_column("order_items", sa.Column("variant_id", sa.Integer(), nullable=True))
    op.add_column("order_items", sa.Column("batch_id", sa.Integer(), nullable=True))
    op.add_column("order_items", sa.Column("batch_code", sa.String(length=40), nullable=True))
    op.create_foreign_key(
        "order_items_variant_id_fkey", "order_items", "product_variants", ["variant_id"], ["id"], ondelete="SET NULL"
    )
    op.create_foreign_key(
        "order_items_batch_id_fkey", "order_items", "production_batches", ["batch_id"], ["id"], ondelete="SET NULL"
    )
    op.create_index(op.f("ix_order_items_variant_id"), "order_items", ["variant_id"], unique=False)
    op.create_index(op.f("ix_order_items_batch_id"), "order_items", ["batch_id"], unique=False)

    # 3. Mở rộng order_lot_allocations (batch_id FEFO) & stock_movements (created_by_id nullable cho Guest/Webhook)
    op.add_column("order_lot_allocations", sa.Column("batch_id", sa.Integer(), nullable=True))
    op.create_foreign_key(
        "order_lot_allocations_batch_id_fkey",
        "order_lot_allocations",
        "production_batches",
        ["batch_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index(op.f("ix_order_lot_allocations_batch_id"), "order_lot_allocations", ["batch_id"], unique=False)
    op.alter_column("stock_movements", "created_by_id", existing_type=sa.Integer(), nullable=True)

    # 4. Tạo bảng payment_transactions (T08.4)
    op.create_table(
        "payment_transactions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("order_id", sa.Integer(), nullable=False),
        sa.Column("transaction_code", sa.String(length=64), nullable=False),
        sa.Column("provider", sa.String(length=20), nullable=False),
        sa.Column("provider_txn_id", sa.String(length=128), nullable=True),
        sa.Column("amount", sa.Numeric(precision=18, scale=2), nullable=False),
        sa.Column("currency", sa.String(length=10), server_default="VND", nullable=False),
        sa.Column("status", sa.String(length=20), server_default="pending", nullable=False),
        sa.Column("transfer_content", sa.String(length=120), nullable=True),
        sa.Column("qr_payload", sa.String(length=1000), nullable=True),
        sa.Column("qr_image_url", sa.String(length=1000), nullable=True),
        sa.Column("payment_url", sa.String(length=2000), nullable=True),
        sa.Column("raw_callback", sa.JSON(), nullable=True),
        sa.Column("paid_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("amount >= 0", name="ck_payment_tx_amount_nonneg"),
        sa.ForeignKeyConstraint(["order_id"], ["orders.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("provider", "provider_txn_id", name="uq_payment_tx_provider_txn_id"),
    )
    op.create_index(op.f("ix_payment_transactions_order_id"), "payment_transactions", ["order_id"], unique=False)
    op.create_index(
        op.f("ix_payment_transactions_transaction_code"),
        "payment_transactions",
        ["transaction_code"],
        unique=True,
    )
    op.create_index(op.f("ix_payment_transactions_provider"), "payment_transactions", ["provider"], unique=False)
    op.create_index(
        op.f("ix_payment_transactions_provider_txn_id"),
        "payment_transactions",
        ["provider_txn_id"],
        unique=False,
    )
    op.create_index(op.f("ix_payment_transactions_status"), "payment_transactions", ["status"], unique=False)
    op.create_index(
        op.f("ix_payment_transactions_transfer_content"),
        "payment_transactions",
        ["transfer_content"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_payment_transactions_transfer_content"), table_name="payment_transactions")
    op.drop_index(op.f("ix_payment_transactions_status"), table_name="payment_transactions")
    op.drop_index(op.f("ix_payment_transactions_provider_txn_id"), table_name="payment_transactions")
    op.drop_index(op.f("ix_payment_transactions_provider"), table_name="payment_transactions")
    op.drop_index(op.f("ix_payment_transactions_transaction_code"), table_name="payment_transactions")
    op.drop_index(op.f("ix_payment_transactions_order_id"), table_name="payment_transactions")
    op.drop_table("payment_transactions")

    op.alter_column("stock_movements", "created_by_id", existing_type=sa.Integer(), nullable=False)
    op.drop_index(op.f("ix_order_lot_allocations_batch_id"), table_name="order_lot_allocations")
    op.drop_constraint("order_lot_allocations_batch_id_fkey", "order_lot_allocations", type_="foreignkey")
    op.drop_column("order_lot_allocations", "batch_id")

    op.drop_index(op.f("ix_order_items_batch_id"), table_name="order_items")
    op.drop_index(op.f("ix_order_items_variant_id"), table_name="order_items")
    op.drop_constraint("order_items_batch_id_fkey", "order_items", type_="foreignkey")
    op.drop_constraint("order_items_variant_id_fkey", "order_items", type_="foreignkey")
    op.drop_column("order_items", "batch_code")
    op.drop_column("order_items", "batch_id")
    op.drop_column("order_items", "variant_id")
    op.create_unique_constraint("order_items_order_id_product_id_key", "order_items", ["order_id", "product_id"])

    op.drop_index(op.f("ix_orders_reservation_token"), table_name="orders")
    op.drop_index(op.f("ix_orders_payment_status"), table_name="orders")
    op.drop_index(op.f("ix_orders_payment_method"), table_name="orders")
    op.drop_index(op.f("ix_orders_customer_id"), table_name="orders")
    op.drop_index(op.f("ix_orders_session_id"), table_name="orders")
    op.drop_index(op.f("ix_orders_source"), table_name="orders")
    op.drop_index(op.f("ix_orders_channel"), table_name="orders")
    op.drop_constraint("orders_customer_id_fkey", "orders", type_="foreignkey")
    op.drop_column("orders", "reservation_token")
    op.drop_column("orders", "paid_at")
    op.drop_column("orders", "payment_status")
    op.drop_column("orders", "payment_method")
    op.drop_column("orders", "discount_amount")
    op.drop_column("orders", "shipping_fee")
    op.drop_column("orders", "subtotal_amount")
    op.drop_column("orders", "customer_email")
    op.drop_column("orders", "customer_id")
    op.drop_column("orders", "session_id")
    op.drop_column("orders", "source")
    op.drop_column("orders", "channel")
    op.alter_column("orders", "created_by_id", existing_type=sa.Integer(), nullable=False)
