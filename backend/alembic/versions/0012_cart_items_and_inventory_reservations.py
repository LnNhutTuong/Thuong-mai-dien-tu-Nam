"""cart_items_and_inventory_reservations

Revision ID: 0012
Revises: 0011
Create Date: 2026-12-25 20:40:00.000000
"""
from alembic import op
import sqlalchemy as sa


revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "cart_items",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("session_id", sa.String(length=64), nullable=True),
        sa.Column("customer_id", sa.Integer(), nullable=True),
        sa.Column("variant_id", sa.Integer(), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("(session_id IS NOT NULL) OR (customer_id IS NOT NULL)", name="ck_cart_items_owner"),
        sa.CheckConstraint("quantity > 0", name="ck_cart_items_quantity_pos"),
        sa.ForeignKeyConstraint(["customer_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["variant_id"], ["product_variants.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("session_id", "variant_id", name="uq_cart_items_session_variant"),
        sa.UniqueConstraint("customer_id", "variant_id", name="uq_cart_items_customer_variant"),
    )
    op.create_index(op.f("ix_cart_items_session_id"), "cart_items", ["session_id"], unique=False)
    op.create_index(op.f("ix_cart_items_customer_id"), "cart_items", ["customer_id"], unique=False)
    op.create_index(op.f("ix_cart_items_variant_id"), "cart_items", ["variant_id"], unique=False)

    op.create_table(
        "inventory_reservations",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("reservation_token", sa.String(length=64), nullable=False),
        sa.Column("session_id", sa.String(length=64), nullable=True),
        sa.Column("customer_id", sa.Integer(), nullable=True),
        sa.Column("variant_id", sa.Integer(), nullable=False),
        sa.Column("product_id", sa.Integer(), nullable=False),
        sa.Column("lot_id", sa.Integer(), nullable=False),
        sa.Column("quantity", sa.Numeric(precision=18, scale=6), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="active", nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("released_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("quantity > 0", name="ck_inv_res_quantity_pos"),
        sa.ForeignKeyConstraint(["customer_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["variant_id"], ["product_variants.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["product_id"], ["products.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["lot_id"], ["inventory_lots.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_inventory_reservations_reservation_token"),
        "inventory_reservations",
        ["reservation_token"],
        unique=False,
    )
    op.create_index(op.f("ix_inventory_reservations_session_id"), "inventory_reservations", ["session_id"], unique=False)
    op.create_index(op.f("ix_inventory_reservations_customer_id"), "inventory_reservations", ["customer_id"], unique=False)
    op.create_index(op.f("ix_inventory_reservations_variant_id"), "inventory_reservations", ["variant_id"], unique=False)
    op.create_index(op.f("ix_inventory_reservations_product_id"), "inventory_reservations", ["product_id"], unique=False)
    op.create_index(op.f("ix_inventory_reservations_lot_id"), "inventory_reservations", ["lot_id"], unique=False)
    op.create_index(op.f("ix_inventory_reservations_status"), "inventory_reservations", ["status"], unique=False)
    op.create_index(op.f("ix_inventory_reservations_expires_at"), "inventory_reservations", ["expires_at"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_inventory_reservations_expires_at"), table_name="inventory_reservations")
    op.drop_index(op.f("ix_inventory_reservations_status"), table_name="inventory_reservations")
    op.drop_index(op.f("ix_inventory_reservations_lot_id"), table_name="inventory_reservations")
    op.drop_index(op.f("ix_inventory_reservations_product_id"), table_name="inventory_reservations")
    op.drop_index(op.f("ix_inventory_reservations_variant_id"), table_name="inventory_reservations")
    op.drop_index(op.f("ix_inventory_reservations_customer_id"), table_name="inventory_reservations")
    op.drop_index(op.f("ix_inventory_reservations_session_id"), table_name="inventory_reservations")
    op.drop_index(op.f("ix_inventory_reservations_reservation_token"), table_name="inventory_reservations")
    op.drop_table("inventory_reservations")

    op.drop_index(op.f("ix_cart_items_variant_id"), table_name="cart_items")
    op.drop_index(op.f("ix_cart_items_customer_id"), table_name="cart_items")
    op.drop_index(op.f("ix_cart_items_session_id"), table_name="cart_items")
    op.drop_table("cart_items")
