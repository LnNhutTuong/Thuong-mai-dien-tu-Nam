"""user session revocation

Revision ID: 8b2e5d0c6a31
Revises: 4f1c9a7d2e10
Create Date: 2026-12-29 16:01:00.000000
"""
from alembic import op
import sqlalchemy as sa


revision = '8b2e5d0c6a31'
down_revision = '4f1c9a7d2e10'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('users', sa.Column('sessions_revoked_at', sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column('users', 'sessions_revoked_at')
