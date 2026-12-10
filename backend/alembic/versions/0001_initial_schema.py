"""Initial P.S. ily schema.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-09
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial_schema"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("display_name", sa.String(length=120), nullable=False),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    op.create_table(
        "vaults",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("checkin_interval_days", sa.Integer(), nullable=False),
        sa.Column("grace_period_days", sa.Integer(), nullable=False),
        sa.Column("last_checkin_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("next_checkin_due_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("grace_ends_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("triggered_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("threshold_m", sa.Integer(), nullable=False),
        sa.Column("total_shares_n", sa.Integer(), nullable=False),
        sa.Column("share_epoch", sa.Integer(), nullable=False),
        sa.Column("wrapped_dek", sa.Text(), nullable=False),
        sa.Column("dek_salt", sa.String(length=255), nullable=False),
        sa.Column("argon2_params", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("checkin_token", sa.String(length=128), nullable=False),
        sa.Column("secondary_contact_email", sa.String(length=320), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("user_id"),
        sa.CheckConstraint(
            "status IN ('ACTIVE', 'GRACE', 'TRIGGERED', 'UNLOCKED', 'PAUSED')",
            name="ck_vaults_status",
        ),
        sa.CheckConstraint("threshold_m >= 2", name="ck_vaults_threshold_min"),
        sa.CheckConstraint("threshold_m <= total_shares_n", name="ck_vaults_threshold_lte_total"),
        sa.CheckConstraint("checkin_interval_days >= 1", name="ck_vaults_interval_min"),
        sa.CheckConstraint("grace_period_days >= 1", name="ck_vaults_grace_min"),
    )
    op.create_index("ix_vaults_checkin_token", "vaults", ["checkin_token"], unique=True)

    op.create_table(
        "vault_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("vault_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("item_type", sa.String(length=20), nullable=False),
        sa.Column("encrypted_title", sa.Text(), nullable=False),
        sa.Column("encrypted_payload", sa.Text(), nullable=False),
        sa.Column("iv", sa.String(length=128), nullable=False),
        sa.Column("content_sha256", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["vault_id"], ["vaults.id"], ondelete="CASCADE"),
        sa.CheckConstraint("item_type IN ('letter', 'instruction')", name="ck_vault_items_type"),
    )
    op.create_index("ix_vault_items_vault_id", "vault_items", ["vault_id"], unique=False)

    op.create_table(
        "trustees",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("vault_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("share_index", sa.Integer(), nullable=False),
        sa.Column("share_epoch", sa.Integer(), nullable=False),
        sa.Column("unlock_token", sa.String(length=128), nullable=False),
        sa.Column("notified_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["vault_id"], ["vaults.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("vault_id", "share_index", "share_epoch", name="uq_trustees_vault_idx_epoch"),
        sa.CheckConstraint("share_index >= 1", name="ck_trustees_share_index_min"),
    )
    op.create_index("ix_trustees_vault_id", "trustees", ["vault_id"], unique=False)
    op.create_index("ix_trustees_unlock_token", "trustees", ["unlock_token"], unique=True)

    op.create_table(
        "switch_events",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True, nullable=False),
        sa.Column("vault_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("event_type", sa.String(length=40), nullable=False),
        sa.Column("payload_json", sa.Text(), nullable=False),
        sa.Column("prev_hash", sa.String(length=64), nullable=False),
        sa.Column("event_hash", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["vault_id"], ["vaults.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_switch_events_vault_id", "switch_events", ["vault_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_switch_events_vault_id", table_name="switch_events")
    op.drop_table("switch_events")
    op.drop_index("ix_trustees_unlock_token", table_name="trustees")
    op.drop_index("ix_trustees_vault_id", table_name="trustees")
    op.drop_table("trustees")
    op.drop_index("ix_vault_items_vault_id", table_name="vault_items")
    op.drop_table("vault_items")
    op.drop_index("ix_vaults_checkin_token", table_name="vaults")
    op.drop_table("vaults")
    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")
