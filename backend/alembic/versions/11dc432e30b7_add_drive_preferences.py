"""add drive preferences

Revision ID: 11dc432e30b7
Revises: 62c7bacc1c95
Create Date: 2026-12-04 14:41:02.824033

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '11dc432e30b7'
down_revision: Union[str, None] = '62c7bacc1c95'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("drive_folder_url", sa.String(), nullable=True))
    op.add_column(
        "users",
        sa.Column("drive_tutorial_dismissed", sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    op.drop_column("users", "drive_tutorial_dismissed")
    op.drop_column("users", "drive_folder_url")
