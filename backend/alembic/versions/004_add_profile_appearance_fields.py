"""Add banner_url and accent_color to users.

Revision ID: 004
Revises: 003
Create Date: 2026-04-05 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "004"
down_revision: Union[str, None] = "003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("banner_url", sa.String(length=1024), nullable=True))
    op.add_column("users", sa.Column("accent_color", sa.String(length=16), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "accent_color")
    op.drop_column("users", "banner_url")