"""climate targets and sync log

Revision ID: d5a7f0b39c84
Revises: 8b2e5d0c6a31
Create Date: 2026-12-29 16:02:00.000000
"""
from alembic import op
import sqlalchemy as sa


revision = 'd5a7f0b39c84'
down_revision = '8b2e5d0c6a31'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'stage_climate_targets',
        sa.Column('stage', sa.String(length=30), nullable=False),
        sa.Column('values', sa.JSON(), nullable=False),
        sa.Column('updated_by_id', sa.Integer(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['updated_by_id'], ['users.id'], ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('stage'),
    )
    op.create_table(
        'batch_climate_syncs',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('batch_id', sa.Integer(), nullable=False),
        sa.Column('stage', sa.String(length=30), nullable=False),
        sa.Column('values', sa.JSON(), nullable=False),
        sa.Column('status', sa.String(length=20), nullable=False),
        sa.Column('error', sa.String(length=300), nullable=True),
        sa.Column('created_by_id', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['batch_id'], ['production_batches.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['created_by_id'], ['users.id'], ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_batch_climate_syncs_batch_id'), 'batch_climate_syncs', ['batch_id'])


def downgrade() -> None:
    op.drop_index(op.f('ix_batch_climate_syncs_batch_id'), table_name='batch_climate_syncs')
    op.drop_table('batch_climate_syncs')
    op.drop_table('stage_climate_targets')
