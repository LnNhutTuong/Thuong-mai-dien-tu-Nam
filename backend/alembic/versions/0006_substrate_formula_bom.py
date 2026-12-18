"""substrate formula BOM

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-18 01:24:36.617699
"""
from alembic import op
import sqlalchemy as sa


revision = '0006'
down_revision = '0005'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "substrate_formulas",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("base_bag_count", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("(CURRENT_TIMESTAMP)"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("(CURRENT_TIMESTAMP)"), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_substrate_formulas_name"), "substrate_formulas", ["name"], unique=False)
    op.create_table(
        "substrate_formula_items",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("formula_id", sa.Integer(), nullable=False),
        sa.Column("product_id", sa.Integer(), nullable=False),
        sa.Column("quantity", sa.Numeric(precision=18, scale=6), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("(CURRENT_TIMESTAMP)"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("(CURRENT_TIMESTAMP)"), nullable=False),
        sa.ForeignKeyConstraint(["formula_id"], ["substrate_formulas.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["product_id"], ["products.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("formula_id", "position"),
        sa.UniqueConstraint("formula_id", "product_id"),
    )
    op.create_index(op.f("ix_substrate_formula_items_formula_id"), "substrate_formula_items", ["formula_id"], unique=False)
    op.create_index(op.f("ix_substrate_formula_items_product_id"), "substrate_formula_items", ["product_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_substrate_formula_items_product_id"), table_name="substrate_formula_items")
    op.drop_index(op.f("ix_substrate_formula_items_formula_id"), table_name="substrate_formula_items")
    op.drop_table("substrate_formula_items")
    op.drop_index(op.f("ix_substrate_formulas_name"), table_name="substrate_formulas")
    op.drop_table("substrate_formulas")
