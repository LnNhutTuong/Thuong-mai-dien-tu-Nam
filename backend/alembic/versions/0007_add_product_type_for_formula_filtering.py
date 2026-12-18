"""add product type for formula filtering

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-18 02:07:38.192103
"""
from alembic import op
import sqlalchemy as sa


revision = '0007'
down_revision = '0006'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "products",
        sa.Column("product_type", sa.String(length=30), server_default="other", nullable=False),
    )
    op.execute(
        sa.text(
            "UPDATE products SET product_type = 'finished_good' "
            "WHERE sku IN ('VCD-SL-50G', 'VCD-SL-100G', 'VCD-SL-250G', 'VCD-TRA-30T', 'VCD-PHOI-2000')"
        )
    )


def downgrade() -> None:
    op.drop_column("products", "product_type")
