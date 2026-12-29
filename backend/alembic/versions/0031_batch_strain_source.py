"""batch strain source

Revision ID: 4f1c9a7d2e10
Revises: bc37a2aad661
Create Date: 2026-12-29 16:00:00.000000
"""
from alembic import op
import sqlalchemy as sa


revision = '4f1c9a7d2e10'
down_revision = 'bc37a2aad661'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('production_batches', sa.Column('strain_source', sa.String(length=255), nullable=True))


def downgrade() -> None:
    op.drop_column('production_batches', 'strain_source')
