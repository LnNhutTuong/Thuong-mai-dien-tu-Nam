"""orders_shipping_tracking

Revision ID: 0014
Revises: 0013
Create Date: 2026-12-26 12:55:00.000000
"""
from alembic import op
import sqlalchemy as sa


revision = "0014"
down_revision = "0013"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("orders", sa.Column("shipping_provider", sa.String(length=20), nullable=True))
    op.add_column("orders", sa.Column("tracking_no", sa.String(length=80), nullable=True))
    op.add_column("orders", sa.Column("shipping_status", sa.String(length=30), nullable=True))
    op.add_column("orders", sa.Column("shipping_raw_status", sa.String(length=80), nullable=True))
    op.add_column("orders", sa.Column("shipping_events", sa.JSON(), nullable=True))
    op.create_index(op.f("ix_orders_shipping_provider"), "orders", ["shipping_provider"], unique=False)
    op.create_index(op.f("ix_orders_tracking_no"), "orders", ["tracking_no"], unique=True)
    op.create_index(op.f("ix_orders_shipping_status"), "orders", ["shipping_status"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_orders_shipping_status"), table_name="orders")
    op.drop_index(op.f("ix_orders_tracking_no"), table_name="orders")
    op.drop_index(op.f("ix_orders_shipping_provider"), table_name="orders")
    op.drop_column("orders", "shipping_events")
    op.drop_column("orders", "shipping_raw_status")
    op.drop_column("orders", "shipping_status")
    op.drop_column("orders", "tracking_no")
    op.drop_column("orders", "shipping_provider")
