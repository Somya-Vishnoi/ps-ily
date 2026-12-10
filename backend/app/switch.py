"""Hash-chained switch event log, chain verifier, and dead-man's switch state machine."""

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import SwitchEvent, Trustee, Vault

GENESIS_PREV_HASH = "0" * 64


def format_event_timestamp(dt: datetime) -> str:
    """Format timestamp deterministically in UTC microsecond precision for hashing."""
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")


def canonical_payload_json(payload: dict) -> str:
    """Serialize event payload deterministically so database round-trips preserve exact bytes."""
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def compute_event_hash(
    prev_hash: str,
    vault_id: uuid.UUID | str,
    event_type: str,
    created_at: datetime,
    payload_json: str,
) -> str:
    """Compute SHA256(prev_hash || vault_id || event_type || timestamp || payload_json)."""
    ts = format_event_timestamp(created_at)
    preimage = f"{prev_hash}|{str(vault_id)}|{event_type}|{ts}|{payload_json}".encode("utf-8")
    return hashlib.sha256(preimage).hexdigest()


def append_switch_event(
    db: Session,
    vault_id: uuid.UUID,
    event_type: str,
    payload: dict,
    created_at: datetime | None = None,
) -> SwitchEvent:
    """Append a hash-chained switch event for a vault.

    Callers should hold a row lock on the parent Vault when concurrent mutations are possible.
    """
    latest = db.scalars(
        select(SwitchEvent)
        .where(SwitchEvent.vault_id == vault_id)
        .order_by(SwitchEvent.id.desc())
        .limit(1)
    ).first()

    prev_hash = latest.event_hash if latest is not None else GENESIS_PREV_HASH
    ts = (created_at or datetime.now(timezone.utc)).astimezone(timezone.utc)
    payload_str = canonical_payload_json(payload)
    event_hash = compute_event_hash(prev_hash, vault_id, event_type, ts, payload_str)

    event = SwitchEvent(
        vault_id=vault_id,
        event_type=event_type,
        payload_json=payload_str,
        prev_hash=prev_hash,
        event_hash=event_hash,
        created_at=ts,
    )
    db.add(event)
    db.flush()
    return event


@dataclass
class AuditVerifyResult:
    valid: bool
    event_count: int
    head_hash: str | None
    broken_at_event_id: int | None
    reason: str | None
    events: list[SwitchEvent]


def verify_vault_audit_chain(db: Session, vault_id: uuid.UUID) -> AuditVerifyResult:
    """Verify the full SHA-256 hash chain for a vault's switch_events."""
    events = list(
        db.scalars(
            select(SwitchEvent)
            .where(SwitchEvent.vault_id == vault_id)
            .order_by(SwitchEvent.id.asc())
        ).all()
    )

    if not events:
        return AuditVerifyResult(
            valid=True,
            event_count=0,
            head_hash=None,
            broken_at_event_id=None,
            reason=None,
            events=[],
        )

    expected_prev = GENESIS_PREV_HASH
    for event in events:
        if not hmac.compare_digest(event.prev_hash, expected_prev):
            return AuditVerifyResult(
                valid=False,
                event_count=len(events),
                head_hash=events[-1].event_hash,
                broken_at_event_id=event.id,
                reason="prev_hash link mismatch (row deleted or chain altered)",
                events=events,
            )

        expected_hash = compute_event_hash(
            event.prev_hash,
            event.vault_id,
            event.event_type,
            event.created_at,
            event.payload_json,
        )
        if not hmac.compare_digest(event.event_hash, expected_hash):
            return AuditVerifyResult(
                valid=False,
                event_count=len(events),
                head_hash=events[-1].event_hash,
                broken_at_event_id=event.id,
                reason="event_hash mismatch (event record modified)",
                events=events,
            )

        expected_prev = event.event_hash

    return AuditVerifyResult(
        valid=True,
        event_count=len(events),
        head_hash=expected_prev,
        broken_at_event_id=None,
        reason=None,
        events=events,
    )


def transition_vault_on_tick(
    db: Session,
    vault: Vault,
    current_time: datetime,
) -> tuple[str | None, str | None]:
    """Apply at most one idempotent state transition to a locked Vault row.

    Returns (new_status, new_event_hash) if a transition occurred.
    """
    if vault.status == "ACTIVE" and vault.next_checkin_due_at <= current_time:
        grace_ends_at = current_time + timedelta(days=vault.grace_period_days)
        vault.status = "GRACE"
        vault.grace_ends_at = grace_ends_at
        event = append_switch_event(
            db,
            vault.id,
            "GRACE_STARTED",
            {
                "next_checkin_due_at": format_event_timestamp(vault.next_checkin_due_at),
                "grace_ends_at": format_event_timestamp(grace_ends_at),
            },
            created_at=current_time,
        )
        return "GRACE", event.event_hash

    if (
        vault.status == "GRACE"
        and vault.grace_ends_at is not None
        and vault.grace_ends_at <= current_time
    ):
        vault.status = "TRIGGERED"
        vault.triggered_at = current_time
        trustees = list(
            db.scalars(
                select(Trustee).where(
                    Trustee.vault_id == vault.id,
                    Trustee.share_epoch == vault.share_epoch,
                )
            ).all()
        )
        notified_count = 0
        for trustee in trustees:
            if trustee.notified_at is None:
                trustee.notified_at = current_time
                notified_count += 1
        event = append_switch_event(
            db,
            vault.id,
            "TRIGGERED",
            {
                "triggered_at": format_event_timestamp(current_time),
                "trustees_notified": notified_count,
            },
            created_at=current_time,
        )
        return "TRIGGERED", event.event_hash

    return None, None


@dataclass
class TickNotification:
    vault_id: uuid.UUID
    vault_title: str
    owner_email: str
    owner_name: str
    secondary_contact_email: str | None
    checkin_token: str
    grace_ends_at: datetime | None
    head_hash: str
    threshold_m: int
    total_shares_n: int
    new_status: str
    trustees: list[tuple[str, str, str]]  # (name, email, unlock_token)


def run_switch_tick(db: Session, now: datetime | None = None) -> dict:
    """Evaluate ACTIVE and GRACE vaults and transition overdue vaults idempotently."""
    current_time = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
    candidate_vaults = list(
        db.scalars(
            select(Vault)
            .where(Vault.status.in_(("ACTIVE", "GRACE")))
            .options(selectinload(Vault.owner), selectinload(Vault.trustees))
            .order_by(Vault.created_at.asc())
            .with_for_update()
        ).all()
    )

    transitioned_to_grace: list[str] = []
    transitioned_to_triggered: list[str] = []
    notifications: list[TickNotification] = []

    for vault in candidate_vaults:
        new_status, event_hash = transition_vault_on_tick(db, vault, current_time)
        if new_status == "GRACE" and event_hash is not None:
            transitioned_to_grace.append(str(vault.id))
            notifications.append(
                TickNotification(
                    vault_id=vault.id,
                    vault_title=vault.title,
                    owner_email=vault.owner.email,
                    owner_name=vault.owner.display_name,
                    secondary_contact_email=vault.secondary_contact_email,
                    checkin_token=vault.checkin_token,
                    grace_ends_at=vault.grace_ends_at,
                    head_hash=event_hash,
                    threshold_m=vault.threshold_m,
                    total_shares_n=vault.total_shares_n,
                    new_status="GRACE",
                    trustees=[],
                )
            )
        elif new_status == "TRIGGERED" and event_hash is not None:
            transitioned_to_triggered.append(str(vault.id))
            notifications.append(
                TickNotification(
                    vault_id=vault.id,
                    vault_title=vault.title,
                    owner_email=vault.owner.email,
                    owner_name=vault.owner.display_name,
                    secondary_contact_email=vault.secondary_contact_email,
                    checkin_token=vault.checkin_token,
                    grace_ends_at=vault.grace_ends_at,
                    head_hash=event_hash,
                    threshold_m=vault.threshold_m,
                    total_shares_n=vault.total_shares_n,
                    new_status="TRIGGERED",
                    trustees=[
                        (t.name, t.email, t.unlock_token)
                        for t in vault.trustees
                        if t.share_epoch == vault.share_epoch
                    ],
                )
            )

    db.commit()
    return {
        "checked": len(candidate_vaults),
        "transitioned_to_grace": transitioned_to_grace,
        "transitioned_to_triggered": transitioned_to_triggered,
        "notifications": notifications,
    }
