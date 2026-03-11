"""add playlist_id to likes and like_count to playlists

Revision ID: d4e5f6a7b8c9
Revises: c3a4e8f2d7b1
Create Date: 2026-03-08

"""
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision = 'd4e5f6a7b8c9'
down_revision = 'c3a4e8f2d7b1'
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table('likes', schema=None) as batch_op:
        batch_op.add_column(sa.Column('playlist_id', sa.Integer(), nullable=True))
        batch_op.create_foreign_key('fk_likes_playlist_id', 'playlists', ['playlist_id'], ['id'])

    with op.batch_alter_table('playlists', schema=None) as batch_op:
        batch_op.add_column(sa.Column('like_count', sa.Integer(), server_default='0', nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('playlists', schema=None) as batch_op:
        batch_op.drop_column('like_count')

    with op.batch_alter_table('likes', schema=None) as batch_op:
        batch_op.drop_constraint('fk_likes_playlist_id', type_='foreignkey')
        batch_op.drop_column('playlist_id')
