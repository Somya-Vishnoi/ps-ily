"""Bot-scanner-safe check-in routes: read-only GET + explicit POST confirmation."""

from datetime import datetime, timedelta, timezone
import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.config import Settings, get_settings
from app.database import get_db
from app.email_service import send_audit_anchor_email
from app.models import Vault
from app.schemas import CheckinConfirmRequest, CheckinConfirmResponse, CheckinStatusResponse
from app.switch import append_switch_event, format_event_timestamp

router = APIRouter(prefix="/api/checkin", tags=["checkin"])


@router.get("/{token}", response_model=CheckinStatusResponse)
def get_checkin_status(token: str, db: Session = Depends(get_db)) -> CheckinStatusResponse:
    """Read-only check-in landing view; email link scanners fetching GET never mutate state."""
    vault = db.scalars(select(Vault).where(Vault.checkin_token == token)).first()
    if vault is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invalid or expired check-in token")

    return CheckinStatusResponse(
        vault_title=vault.title,
        status=vault.status,
        last_checkin_at=vault.last_checkin_at,
        next_checkin_due_at=vault.next_checkin_due_at,
        grace_ends_at=vault.grace_ends_at,
        triggered_at=vault.triggered_at,
        checkin_interval_days=vault.checkin_interval_days,
        grace_period_days=vault.grace_period_days,
        can_confirm=vault.status in ("ACTIVE", "GRACE", "PAUSED"),
    )


@router.post("/confirm", response_model=CheckinConfirmResponse)
def confirm_checkin(
    payload: CheckinConfirmRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> CheckinConfirmResponse:
    """Confirm owner is alive: resets switch timer, rotates checkin_token, logs CHECKIN event."""
    vault = db.scalars(
        select(Vault)
        .where(Vault.checkin_token == payload.token)
        .options(selectinload(Vault.owner))
        .with_for_update()
    ).first()
    if vault is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invalid or expired check-in token")

    if vault.status in ("TRIGGERED", "UNLOCKED"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Vault has already reached {vault.status}; check-in can no longer reset the switch",
        )

    now = datetime.now(timezone.utc)
    previous_status = vault.status
    vault.status = "ACTIVE"
    vault.last_checkin_at = now
    vault.next_checkin_due_at = now + timedelta(days=vault.checkin_interval_days)
    vault.grace_ends_at = None
    vault.checkin_token = secrets.token_urlsafe(32)

    event = append_switch_event(
        db,
        vault.id,
        "CHECKIN",
        {
            "previous_status": previous_status,
            "last_checkin_at": format_event_timestamp(now),
            "next_checkin_due_at": format_event_timestamp(vault.next_checkin_due_at),
        },
        created_at=now,
    )
    db.commit()

    send_audit_anchor_email(
        settings,
        vault_id=vault.id,
        kind="checkin",
        owner_email=vault.owner.email,
        owner_name=vault.owner.display_name,
        vault_title=vault.title,
        next_checkin_due_at=vault.next_checkin_due_at,
        checkin_token=vault.checkin_token,
        head_hash=event.event_hash,
        headline="Check-in Confirmed",
    )

    return CheckinConfirmResponse(
        ok=True,
        status=vault.status,
        last_checkin_at=vault.last_checkin_at,
        next_checkin_due_at=vault.next_checkin_due_at,
        head_event_hash=event.event_hash,
    )
