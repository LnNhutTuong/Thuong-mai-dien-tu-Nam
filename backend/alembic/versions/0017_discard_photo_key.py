"""FR-ERP-05: anh phieu huy chuyen sang MinIO, database chi giu khoa file

Revision ID: 0017
Revises: 0016
Create Date: 2026-12-28
"""
from alembic import op
import sqlalchemy as sa


revision = "0017"
down_revision = "0016"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("production_batch_discards", sa.Column("photo_key", sa.String(length=255), nullable=True))
    # Phieu ghi truoc khi co MinIO van giu anh trong cot cu va van xem duoc
    op.alter_column("production_batch_discards", "photo", existing_type=sa.LargeBinary(), nullable=True)


def downgrade() -> None:
    # Phieu da luu anh tren MinIO se co cot photo rong sau khi ha cap
    op.execute("UPDATE production_batch_discards SET photo = ''::bytea WHERE photo IS NULL")
    op.alter_column("production_batch_discards", "photo", existing_type=sa.LargeBinary(), nullable=False)
    op.drop_column("production_batch_discards", "photo_key")
