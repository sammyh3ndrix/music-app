"""phase1 playlist item richness

Revision ID: 970d7774d04f
Revises: 
Create Date: 2026-02-27 14:00:19.297586

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '970d7774d04f'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('playlist_items') as batch_op:
        batch_op.add_column(sa.Column('title', sa.String(), nullable=True))
        batch_op.add_column(sa.Column('artist', sa.String(), nullable=True))
        batch_op.add_column(sa.Column('provider', sa.String(), nullable=True))
        batch_op.add_column(sa.Column('provider_id', sa.String(), nullable=True))
        batch_op.add_column(sa.Column('duration_ms', sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column('artwork_url', sa.String(), nullable=True))
        batch_op.add_column(sa.Column('genre', sa.String(), nullable=True))
        batch_op.add_column(sa.Column('mood', sa.String(), nullable=True))
        batch_op.add_column(sa.Column('popularity', sa.Integer(), nullable=True))
        batch_op.create_index('ix_playlist_items_provider_id', ['provider_id'], unique=False)


def downgrade() -> None:
    with op.batch_alter_table('playlist_items') as batch_op:
        batch_op.drop_index('ix_playlist_items_provider_id')
        batch_op.drop_column('popularity')
        batch_op.drop_column('mood')
        batch_op.drop_column('genre')
        batch_op.drop_column('artwork_url')
        batch_op.drop_column('duration_ms')
        batch_op.drop_column('provider_id')
        batch_op.drop_column('provider')
        batch_op.drop_column('artist')
        batch_op.drop_column('title')
