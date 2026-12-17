"""p1 ecom_catalog tables

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-17 15:52:00.000000
"""
from alembic import op
import sqlalchemy as sa


revision = '0005'
down_revision = '0004'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'ecom_products',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('category_id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=255), nullable=False),
        sa.Column('slug', sa.String(length=255), nullable=False),
        sa.Column('short_desc', sa.String(length=500), nullable=True),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('uses', sa.String(length=500), nullable=True),
        sa.Column('usage_guide', sa.Text(), nullable=True),
        sa.Column('certifications', sa.JSON(), nullable=False),
        sa.Column('images', sa.JSON(), nullable=False),
        sa.Column('is_combo', sa.Boolean(), nullable=False),
        sa.Column('default_batch_code', sa.String(length=50), nullable=True),
        sa.Column('seo_title', sa.String(length=255), nullable=True),
        sa.Column('seo_desc', sa.String(length=500), nullable=True),
        sa.Column('sort_order', sa.Integer(), nullable=False),
        sa.Column('is_published', sa.Boolean(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        sa.ForeignKeyConstraint(['category_id'], ['product_categories.id'], ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('slug'),
    )
    op.create_index(op.f('ix_ecom_products_category_id'), 'ecom_products', ['category_id'], unique=False)

    op.create_table(
        'product_variants',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('ecom_product_id', sa.Integer(), nullable=False),
        sa.Column('product_id', sa.Integer(), nullable=False),
        sa.Column('pack_label', sa.String(length=100), nullable=False),
        sa.Column('weight_grams', sa.Integer(), nullable=False),
        sa.Column('retail_price', sa.Numeric(precision=14, scale=2), nullable=False),
        sa.Column('compare_at_price', sa.Numeric(precision=14, scale=2), nullable=True),
        sa.Column('b2b_tiers', sa.JSON(), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        sa.ForeignKeyConstraint(['ecom_product_id'], ['ecom_products.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['product_id'], ['products.id'], ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('ecom_product_id', 'pack_label'),
    )
    op.create_index(op.f('ix_product_variants_ecom_product_id'), 'product_variants', ['ecom_product_id'], unique=False)
    op.create_index(op.f('ix_product_variants_product_id'), 'product_variants', ['product_id'], unique=False)

    op.create_table(
        'combo_items',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('combo_product_id', sa.Integer(), nullable=False),
        sa.Column('component_variant_id', sa.Integer(), nullable=False),
        sa.Column('quantity', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        sa.ForeignKeyConstraint(['combo_product_id'], ['ecom_products.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['component_variant_id'], ['product_variants.id'], ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('combo_product_id', 'component_variant_id'),
    )
    op.create_index(op.f('ix_combo_items_combo_product_id'), 'combo_items', ['combo_product_id'], unique=False)
    op.create_index(op.f('ix_combo_items_component_variant_id'), 'combo_items', ['component_variant_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_combo_items_component_variant_id'), table_name='combo_items')
    op.drop_index(op.f('ix_combo_items_combo_product_id'), table_name='combo_items')
    op.drop_table('combo_items')
    op.drop_index(op.f('ix_product_variants_product_id'), table_name='product_variants')
    op.drop_index(op.f('ix_product_variants_ecom_product_id'), table_name='product_variants')
    op.drop_table('product_variants')
    op.drop_index(op.f('ix_ecom_products_category_id'), table_name='ecom_products')
    op.drop_table('ecom_products')
