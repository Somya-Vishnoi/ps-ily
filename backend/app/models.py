"""SQLAlchemy database models for P.S. ily."""

from datetime import datetime, timezone
import uuid

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


VAULT_STATUSES = ("ACTIVE", "GRACE", "TRIGGERED", "UNLOCKED", "PAUSED")
ITEM_TYPES = ("letter", "instruction")


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(320), unique=True, nullable=False, index=True)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)

    vault: Mapped["Vault | None"] = relationship(
        "Vault",
        back_populates="owner",
        uselist=False,
        cascade="all, delete-orphan",
    )


class Vault(Base):
    __tablename__ = "vaults"
    __table_args__ = (
        CheckConstraint(
            "status IN ('ACTIVE', 'GRACE', 'TRIGGERED', 'UNLOCKED', 'PAUSED')",
            name="ck_vaults_status",
        ),
        CheckConstraint("threshold_m >= 2", name="ck_vaults_threshold_min"),
        CheckConstraint("threshold_m <= total_shares_n", name="ck_vaults_threshold_lte_total"),
        CheckConstraint("checkin_interval_days >= 1", name="ck_vaults_interval_min"),
        CheckConstraint("grace_period_days >= 1", name="ck_vaults_grace_min"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="ACTIVE")
    checkin_interval_days: Mapped[int] = mapped_column(Integer, nullable=False)
    grace_period_days: Mapped[int] = mapped_column(Integer, nullable=False)
    last_checkin_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    next_checkin_due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    grace_ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    triggered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    threshold_m: Mapped[int] = mapped_column(Integer, nullable=False)
    total_shares_n: Mapped[int] = mapped_column(Integer, nullable=False)
    share_epoch: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    wrapped_dek: Mapped[str] = mapped_column(Text, nullable=False)
    dek_salt: Mapped[str] = mapped_column(String(255), nullable=False)
    argon2_params: Mapped[dict] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"),
        nullable=False,
    )
    checkin_token: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    secondary_contact_email: Mapped[str | None] = mapped_column(String(320), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)

    owner: Mapped["User"] = relationship("User", back_populates="vault")
    items: Mapped[list["VaultItem"]] = relationship(
        "VaultItem",
        back_populates="vault",
        cascade="all, delete-orphan",
        order_by="VaultItem.created_at.asc()",
    )
    trustees: Mapped[list["Trustee"]] = relationship(
        "Trustee",
        back_populates="vault",
        cascade="all, delete-orphan",
        order_by="Trustee.share_index.asc()",
    )
    switch_events: Mapped[list["SwitchEvent"]] = relationship(
        "SwitchEvent",
        back_populates="vault",
        cascade="all, delete-orphan",
        order_by="SwitchEvent.id.asc()",
    )


class VaultItem(Base):
    __tablename__ = "vault_items"
    __table_args__ = (
        CheckConstraint("item_type IN ('letter', 'instruction')", name="ck_vault_items_type"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    vault_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("vaults.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    item_type: Mapped[str] = mapped_column(String(20), nullable=False)
    encrypted_title: Mapped[str] = mapped_column(Text, nullable=False)
    encrypted_payload: Mapped[str] = mapped_column(Text, nullable=False)
    iv: Mapped[str] = mapped_column(String(128), nullable=False)
    content_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        onupdate=utc_now,
    )

    vault: Mapped["Vault"] = relationship("Vault", back_populates="items")


class Trustee(Base):
    __tablename__ = "trustees"
    __table_args__ = (
        UniqueConstraint("vault_id", "share_index", "share_epoch", name="uq_trustees_vault_idx_epoch"),
        CheckConstraint("share_index >= 1", name="ck_trustees_share_index_min"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    vault_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("vaults.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(320), nullable=False)
    share_index: Mapped[int] = mapped_column(Integer, nullable=False)
    share_epoch: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    unlock_token: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    notified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    vault: Mapped["Vault"] = relationship("Vault", back_populates="trustees")


class SwitchEvent(Base):
    __tablename__ = "switch_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    vault_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("vaults.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    event_type: Mapped[str] = mapped_column(String(40), nullable=False)
    payload_json: Mapped[str] = mapped_column(Text, nullable=False)
    prev_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    event_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)

    vault: Mapped["Vault"] = relationship("Vault", back_populates="switch_events")
