"""iot_batch_snapshots

Revision ID: 0011
Revises: 0010
Create Date: 2026-12-23 15:30:00.000000
"""
from alembic import op
import sqlalchemy as sa


revision = '0011'
down_revision = '0010'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('iot_batch_snapshots',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('production_batch_id', sa.Integer(), nullable=False),
    sa.Column('batch_code', sa.String(length=30), nullable=False),
    sa.Column('stage', sa.String(length=30), nullable=False),
    sa.Column('payload', sa.JSON(), nullable=False),
    sa.Column('sha256', sa.String(length=64), nullable=False),
    sa.Column('source', sa.String(length=20), nullable=False),
    sa.Column('window_start', sa.DateTime(timezone=True), nullable=False),
    sa.Column('window_end', sa.DateTime(timezone=True), nullable=False),
    sa.Column('captured_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['production_batch_id'], ['production_batches.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('batch_code', 'stage')
    )
    op.create_index(op.f('ix_iot_batch_snapshots_batch_code'), 'iot_batch_snapshots', ['batch_code'], unique=False)
    op.create_index(op.f('ix_iot_batch_snapshots_production_batch_id'), 'iot_batch_snapshots', ['production_batch_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_iot_batch_snapshots_production_batch_id'), table_name='iot_batch_snapshots')
    op.drop_index(op.f('ix_iot_batch_snapshots_batch_code'), table_name='iot_batch_snapshots')
    op.drop_table('iot_batch_snapshots')
