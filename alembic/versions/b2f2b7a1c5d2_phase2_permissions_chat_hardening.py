"""phase2 permissions chat hardening

Revision ID: b2f2b7a1c5d2
Revises: 970d7774d04f
Create Date: 2026-02-27
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = 'b2f2b7a1c5d2'
down_revision: Union[str, Sequence[str], None] = '970d7774d04f'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('playlists') as batch_op:
        batch_op.add_column(sa.Column('visibility', sa.String(), nullable=True, server_default='private'))

    with op.batch_alter_table('messages') as batch_op:
        batch_op.add_column(sa.Column('is_deleted', sa.Boolean(), nullable=True, server_default=sa.text('0')))
        batch_op.add_column(sa.Column('reported', sa.Boolean(), nullable=True, server_default=sa.text('0')))

    op.create_table(
        'playlist_collaborators',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('playlist_id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('role', sa.String(), nullable=True, server_default='viewer'),
        sa.Column('created_at', sa.DateTime(), nullable=True),
    )
    op.create_index('ix_playlist_collaborators_playlist_id', 'playlist_collaborators', ['playlist_id'], unique=False)
    op.create_index('ix_playlist_collaborators_user_id', 'playlist_collaborators', ['user_id'], unique=False)

    op.create_table(
        'message_reads',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('conversation_id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('last_read_message_id', sa.Integer(), nullable=True),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
    )
    op.create_index('ix_message_reads_conversation_id', 'message_reads', ['conversation_id'], unique=False)
    op.create_index('ix_message_reads_user_id', 'message_reads', ['user_id'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_message_reads_user_id', table_name='message_reads')
    op.drop_index('ix_message_reads_conversation_id', table_name='message_reads')
    op.drop_table('message_reads')

    op.drop_index('ix_playlist_collaborators_user_id', table_name='playlist_collaborators')
    op.drop_index('ix_playlist_collaborators_playlist_id', table_name='playlist_collaborators')
    op.drop_table('playlist_collaborators')

    with op.batch_alter_table('messages') as batch_op:
        batch_op.drop_column('reported')
        batch_op.drop_column('is_deleted')

    with op.batch_alter_table('playlists') as batch_op:
        batch_op.drop_column('visibility')
