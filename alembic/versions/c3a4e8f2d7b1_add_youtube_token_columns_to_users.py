"""add youtube token columns to users

Revision ID: c3a4e8f2d7b1
Revises: b2f2b7a1c5d2
Create Date: 2026-03-08
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = 'c3a4e8f2d7b1'
down_revision: Union[str, Sequence[str], None] = 'b2f2b7a1c5d2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('users') as batch_op:
        batch_op.add_column(sa.Column('youtube_access_token', sa.String(), nullable=True))
        batch_op.add_column(sa.Column('youtube_refresh_token', sa.String(), nullable=True))
        batch_op.add_column(sa.Column('youtube_expires_at', sa.DateTime(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('users') as batch_op:
        batch_op.drop_column('youtube_expires_at')
        batch_op.drop_column('youtube_refresh_token')
        batch_op.drop_column('youtube_access_token')
