"""customers_addresses_loyalty

Revision ID: 0034_customers_loyalty
Revises: d5a7f0b39c84
Create Date: 2026-12-26 22:05:00.000000
"""
from alembic import op
import sqlalchemy as sa


revision = "0034_customers_loyalty"
down_revision = "d5a7f0b39c84"
branch_labels = None
depends_on = None


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    if not inspector.has_table("customers"):
        op.create_table(
            "customers",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("phone", sa.String(length=20), nullable=True),
            sa.Column("email", sa.String(length=255), nullable=True),
            sa.Column("full_name", sa.String(length=255), server_default="", nullable=False),
            sa.Column("avatar_url", sa.String(length=500), nullable=True),
            sa.Column("oauth_provider", sa.String(length=20), nullable=True),
            sa.Column("oauth_sub", sa.String(length=128), nullable=True),
            sa.Column("loyalty_points", sa.Integer(), server_default="0", nullable=False),
            sa.Column("lifetime_points", sa.Integer(), server_default="0", nullable=False),
            sa.Column("loyalty_tier", sa.String(length=20), server_default="dong", nullable=False),
            sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
            sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
            sa.CheckConstraint("loyalty_points >= 0", name="ck_customers_loyalty_points_nonneg"),
            sa.CheckConstraint("lifetime_points >= 0", name="ck_customers_lifetime_points_nonneg"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("oauth_provider", "oauth_sub", name="uq_customers_oauth_provider_sub"),
        )
        op.create_index(op.f("ix_customers_phone"), "customers", ["phone"], unique=True)
        op.create_index(op.f("ix_customers_email"), "customers", ["email"], unique=True)
        op.create_index(op.f("ix_customers_oauth_provider"), "customers", ["oauth_provider"], unique=False)
        op.create_index(op.f("ix_customers_oauth_sub"), "customers", ["oauth_sub"], unique=False)
        op.create_index(op.f("ix_customers_loyalty_tier"), "customers", ["loyalty_tier"], unique=False)

    if not inspector.has_table("customer_addresses"):
        op.create_table(
            "customer_addresses",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("customer_id", sa.Integer(), nullable=False),
            sa.Column("label", sa.String(length=50), server_default="Nhà riêng", nullable=False),
            sa.Column("recipient_name", sa.String(length=255), nullable=False),
            sa.Column("phone", sa.String(length=30), nullable=False),
            sa.Column("province", sa.String(length=120), nullable=False),
            sa.Column("ward", sa.String(length=120), nullable=False),
            sa.Column("street_address", sa.String(length=500), nullable=False),
            sa.Column("is_default", sa.Boolean(), server_default=sa.text("false"), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
            sa.ForeignKeyConstraint(["customer_id"], ["customers.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(op.f("ix_customer_addresses_customer_id"), "customer_addresses", ["customer_id"], unique=False)

    if not inspector.has_table("loyalty_transactions"):
        op.create_table(
            "loyalty_transactions",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("customer_id", sa.Integer(), nullable=False),
            sa.Column("points", sa.Integer(), nullable=False),
            sa.Column("balance_after", sa.Integer(), nullable=False),
            sa.Column("reason", sa.String(length=255), nullable=False),
            sa.Column("reference_type", sa.String(length=30), nullable=False),
            sa.Column("reference_id", sa.String(length=100), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
            sa.CheckConstraint("points <> 0", name="ck_loyalty_tx_points_nonzero"),
            sa.ForeignKeyConstraint(["customer_id"], ["customers.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("reference_type", "reference_id", name="uq_loyalty_tx_reference"),
        )
        op.create_index(op.f("ix_loyalty_transactions_customer_id"), "loyalty_transactions", ["customer_id"], unique=False)
        op.create_index(op.f("ix_loyalty_transactions_reference_type"), "loyalty_transactions", ["reference_type"], unique=False)
        op.create_index(op.f("ix_loyalty_transactions_reference_id"), "loyalty_transactions", ["reference_id"], unique=False)

    order_cols = {c["name"] for c in inspector.get_columns("orders")}
    if "ecom_customer_id" not in order_cols:
        op.add_column("orders", sa.Column("ecom_customer_id", sa.Integer(), nullable=True))
        op.create_foreign_key(
            "orders_ecom_customer_id_fkey",
            "orders",
            "customers",
            ["ecom_customer_id"],
            ["id"],
            ondelete="SET NULL",
        )
        op.create_index(op.f("ix_orders_ecom_customer_id"), "orders", ["ecom_customer_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_orders_ecom_customer_id"), table_name="orders")
    op.drop_constraint("orders_ecom_customer_id_fkey", "orders", type_="foreignkey")
    op.drop_column("orders", "ecom_customer_id")

    op.drop_index(op.f("ix_loyalty_transactions_reference_id"), table_name="loyalty_transactions")
    op.drop_index(op.f("ix_loyalty_transactions_reference_type"), table_name="loyalty_transactions")
    op.drop_index(op.f("ix_loyalty_transactions_customer_id"), table_name="loyalty_transactions")
    op.drop_table("loyalty_transactions")

    op.drop_index(op.f("ix_customer_addresses_customer_id"), table_name="customer_addresses")
    op.drop_table("customer_addresses")

    op.drop_index(op.f("ix_customers_loyalty_tier"), table_name="customers")
    op.drop_index(op.f("ix_customers_oauth_sub"), table_name="customers")
    op.drop_index(op.f("ix_customers_oauth_provider"), table_name="customers")
    op.drop_index(op.f("ix_customers_email"), table_name="customers")
    op.drop_index(op.f("ix_customers_phone"), table_name="customers")
    op.drop_table("customers")
