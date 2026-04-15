"""Add is_public to servers and member_role to server_members.

Revision ID: 002
Revises: None
Create Date: 2026-04-02 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '002'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add is_public column to servers table
    op.add_column('servers', sa.Column('is_public', sa.Boolean(), nullable=False, server_default='false'))
    op.create_index(op.f('ix_servers_is_public'), 'servers', ['is_public'], unique=False)

    # Create MemberRole enum type with labels matching SQLAlchemy Enum(MemberRole).
    member_role_enum = postgresql.ENUM('OWNER', 'ADMIN', 'MEMBER', name='memberrole')
    member_role_enum.create(op.get_bind(), checkfirst=True)

    # Add member_role column to server_members table
    op.add_column(
        'server_members',
        sa.Column('member_role', member_role_enum, nullable=False, server_default='MEMBER'),
    )


def downgrade() -> None:
    # Remove member_role column from server_members table
    op.drop_column('server_members', 'member_role')

    # Drop MemberRole enum type
    member_role_enum = postgresql.ENUM('OWNER', 'ADMIN', 'MEMBER', name='memberrole')
    member_role_enum.drop(op.get_bind(), checkfirst=True)

    # Remove is_public from servers table
    op.drop_index(op.f('ix_servers_is_public'), table_name='servers')
    op.drop_column('servers', 'is_public')
