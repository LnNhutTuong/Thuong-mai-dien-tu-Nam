"""FR-ERP-05: phieu huy bich nhiem (so luong, loai moc, day ke, anh)

Revision ID: 0016
Revises: 0015
Create Date: 2026-12-28
"""
from alembic import op
import sqlalchemy as sa


revision = "0016"
down_revision = "0015"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "production_batch_discards",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("batch_id", sa.Integer(), sa.ForeignKey("production_batches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("contaminant", sa.String(length=30), nullable=False),
        sa.Column("shelf_row", sa.Integer(), nullable=False),
        sa.Column("note", sa.String(length=500), nullable=True),
        sa.Column("photo", sa.LargeBinary(), nullable=False),
        sa.Column("photo_type", sa.String(length=30), nullable=False),
        sa.Column("photo_sha256", sa.String(length=64), nullable=False),
        sa.Column("created_by_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("quantity > 0", name="ck_batch_discard_quantity"),
        sa.CheckConstraint("shelf_row BETWEEN 1 AND 7", name="ck_batch_discard_shelf_row"),
    )
    op.create_index("ix_production_batch_discards_batch_id", "production_batch_discards", ["batch_id"])
    op.create_index("ix_production_batch_discards_created_by_id", "production_batch_discards", ["created_by_id"])


def downgrade() -> None:
    op.drop_table("production_batch_discards")
