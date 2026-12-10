"""Owner vault routes: create, inspect, manage encrypted items, simulate ticks, and verify audit log."""

from datetime import datetime, timedelta, timezone
import secrets
import uuid

from fastapi import APIRouter, Body, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, selectinload

from app.config import Settings, get_settings
from app.database import get_db
from app.dependencies import get_current_user
from app.email_service import (
    dispatch_tick_notifications,
    get_vault_outbox,
    send_audit_anchor_email,
)
from app.models import Trustee, User, Vault, VaultItem
from app.schemas import (
    AuditVerifyResponse,
    OutboxEmailResponse,
    SimulateTickRequest,
    SwitchEventResponse,
    VaultCreate,
    VaultItemCreate,
    VaultItemResponse,
    VaultItemUpdate,
    VaultResponse,
    VaultRotateRequest,
)
from app.switch import (
    TickNotification,
    append_switch_event,
    format_event_timestamp,
    transition_vault_on_tick,
    verify_vault_audit_chain,
)

router = APIRouter(prefix="/api/vault", tags=["vault"])


def _load_user_vault(db: Session, user_id: uuid.UUID, for_update: bool = False) -> Vault:
    stmt = (
        select(Vault)
        .where(Vault.user_id == user_id)
        .options(
            selectinload(Vault.trustees),
            selectinload(Vault.items),
            selectinload(Vault.switch_events),
        )
    )
    if for_update:
        stmt = stmt.with_for_update()
    vault = db.scalars(stmt).first()
    if vault is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vault has not been created yet",
        )
    return vault


def _serialize_vault(vault: Vault, settings: Settings) -> VaultResponse:
    head_hash = vault.switch_events[-1].event_hash if vault.switch_events else None
    return VaultResponse(
        id=vault.id,
        user_id=vault.user_id,
        title=vault.title,
        status=vault.status,
        checkin_interval_days=vault.checkin_interval_days,
        grace_period_days=vault.grace_period_days,
        last_checkin_at=vault.last_checkin_at,
        next_checkin_due_at=vault.next_checkin_due_at,
        grace_ends_at=vault.grace_ends_at,
        triggered_at=vault.triggered_at,
        threshold_m=vault.threshold_m,
        total_shares_n=vault.total_shares_n,
        share_epoch=vault.share_epoch,
        wrapped_dek=vault.wrapped_dek,
        dek_salt=vault.dek_salt,
        argon2_params=vault.argon2_params,
        checkin_token=vault.checkin_token,
        secondary_contact_email=vault.secondary_contact_email,
        created_at=vault.created_at,
        trustees=vault.trustees,
        items=vault.items,
        switch_events=vault.switch_events,
        head_hash=head_hash,
        demo_mode_enabled=settings.is_demo_enabled,
    )


def _assert_vault_editable(vault: Vault) -> None:
    if vault.status in ("TRIGGERED", "UNLOCKED"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Vault items cannot be modified when status is {vault.status}",
        )


@router.post("", response_model=VaultResponse, status_code=status.HTTP_201_CREATED)
def create_vault(
    payload: VaultCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> VaultResponse:
    existing = db.scalars(select(Vault).where(Vault.user_id == current_user.id)).first()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A vault already exists for this account",
        )

    now = datetime.now(timezone.utc)
    vault = Vault(
        user_id=current_user.id,
        title=payload.title.strip(),
        status="ACTIVE",
        checkin_interval_days=payload.checkin_interval_days,
        grace_period_days=payload.grace_period_days,
        last_checkin_at=now,
        next_checkin_due_at=now + timedelta(days=payload.checkin_interval_days),
        grace_ends_at=None,
        triggered_at=None,
        threshold_m=payload.threshold_m,
        total_shares_n=payload.total_shares_n,
        share_epoch=1,
        wrapped_dek=payload.wrapped_dek,
        dek_salt=payload.dek_salt,
        argon2_params=payload.argon2_params,
        checkin_token=secrets.token_urlsafe(32),
        secondary_contact_email=(
            payload.secondary_contact_email.strip().lower()
            if payload.secondary_contact_email
            else None
        ),
        created_at=now,
    )
    db.add(vault)
    db.flush()

    for trustee_in in payload.trustees:
        db.add(
            Trustee(
                vault_id=vault.id,
                name=trustee_in.name.strip(),
                email=trustee_in.email.strip().lower(),
                share_index=trustee_in.share_index,
                share_epoch=1,
                unlock_token=secrets.token_urlsafe(32),
            )
        )

    for item_in in payload.items:
        db.add(
            VaultItem(
                vault_id=vault.id,
                item_type=item_in.item_type,
                encrypted_title=item_in.encrypted_title,
                encrypted_payload=item_in.encrypted_payload,
                iv=item_in.iv,
                content_sha256=item_in.content_sha256,
                created_at=now,
                updated_at=now,
            )
        )

    created_event = append_switch_event(
        db,
        vault.id,
        "VAULT_CREATED",
        {
            "threshold_m": payload.threshold_m,
            "total_shares_n": payload.total_shares_n,
            "checkin_interval_days": payload.checkin_interval_days,
            "grace_period_days": payload.grace_period_days,
            "next_checkin_due_at": format_event_timestamp(vault.next_checkin_due_at),
        },
        created_at=now,
    )

    db.commit()
    loaded = _load_user_vault(db, current_user.id)

    send_audit_anchor_email(
        settings,
        vault_id=loaded.id,
        kind="vault_created",
        owner_email=current_user.email,
        owner_name=current_user.display_name,
        vault_title=loaded.title,
        next_checkin_due_at=loaded.next_checkin_due_at,
        checkin_token=loaded.checkin_token,
        head_hash=created_event.event_hash,
        headline="Vault Created",
    )

    return _serialize_vault(loaded, settings)


@router.get("", response_model=VaultResponse)
def get_vault(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> VaultResponse:
    vault = _load_user_vault(db, current_user.id)
    return _serialize_vault(vault, settings)


@router.post("/items", response_model=VaultItemResponse, status_code=status.HTTP_201_CREATED)
def create_vault_item(
    payload: VaultItemCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> VaultItem:
    vault = _load_user_vault(db, current_user.id, for_update=True)
    _assert_vault_editable(vault)

    now = datetime.now(timezone.utc)
    item = VaultItem(
        vault_id=vault.id,
        item_type=payload.item_type,
        encrypted_title=payload.encrypted_title,
        encrypted_payload=payload.encrypted_payload,
        iv=payload.iv,
        content_sha256=payload.content_sha256,
        created_at=now,
        updated_at=now,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/items/{item_id}", response_model=VaultItemResponse)
def update_vault_item(
    item_id: uuid.UUID,
    payload: VaultItemUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> VaultItem:
    vault = _load_user_vault(db, current_user.id, for_update=True)
    _assert_vault_editable(vault)

    item = db.scalars(
        select(VaultItem).where(VaultItem.id == item_id, VaultItem.vault_id == vault.id)
    ).first()
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vault item not found")

    item.item_type = payload.item_type
    item.encrypted_title = payload.encrypted_title
    item.encrypted_payload = payload.encrypted_payload
    item.iv = payload.iv
    item.content_sha256 = payload.content_sha256
    item.updated_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(item)
    return item


@router.delete("/items/{item_id}")
def delete_vault_item(
    item_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, bool]:
    vault = _load_user_vault(db, current_user.id, for_update=True)
    _assert_vault_editable(vault)

    item = db.scalars(
        select(VaultItem).where(VaultItem.id == item_id, VaultItem.vault_id == vault.id)
    ).first()
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vault item not found")

    db.delete(item)
    db.commit()
    return {"ok": True}


@router.post("/pause", response_model=VaultResponse)
def pause_vault(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> VaultResponse:
    vault = _load_user_vault(db, current_user.id, for_update=True)
    if vault.status not in ("ACTIVE", "GRACE"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot pause vault from status {vault.status}",
        )
    now = datetime.now(timezone.utc)
    prev_status = vault.status
    vault.status = "PAUSED"
    vault.grace_ends_at = None
    append_switch_event(
        db,
        vault.id,
        "PAUSED",
        {"previous_status": prev_status},
        created_at=now,
    )
    db.commit()
    loaded = _load_user_vault(db, current_user.id)
    return _serialize_vault(loaded, settings)


@router.post("/resume", response_model=VaultResponse)
def resume_vault(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> VaultResponse:
    vault = _load_user_vault(db, current_user.id, for_update=True)
    if vault.status != "PAUSED":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Vault is not paused",
        )
    now = datetime.now(timezone.utc)
    vault.status = "ACTIVE"
    vault.last_checkin_at = now
    vault.next_checkin_due_at = now + timedelta(days=vault.checkin_interval_days)
    vault.grace_ends_at = None
    append_switch_event(
        db,
        vault.id,
        "RESUMED",
        {"next_checkin_due_at": format_event_timestamp(vault.next_checkin_due_at)},
        created_at=now,
    )
    db.commit()
    loaded = _load_user_vault(db, current_user.id)
    return _serialize_vault(loaded, settings)


@router.post("/simulate-tick", response_model=VaultResponse)
def simulate_tick(
    payload: SimulateTickRequest = Body(default_factory=SimulateTickRequest),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> VaultResponse:
    if not settings.is_demo_enabled:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo tick simulation is disabled in this environment",
        )

    vault = _load_user_vault(db, current_user.id, for_update=True)
    if vault.status == "PAUSED":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Vault switch is paused. Resume before simulating overdue ticks.",
        )
    if vault.status in ("TRIGGERED", "UNLOCKED"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Vault is already {vault.status}",
        )

    now = datetime.now(timezone.utc)
    notifications: list[TickNotification] = []
    for step_idx in range(payload.steps):
        step_time = now + timedelta(microseconds=step_idx)
        if vault.status == "ACTIVE":
            vault.next_checkin_due_at = step_time - timedelta(seconds=1)
            new_status, event_hash = transition_vault_on_tick(db, vault, step_time)
            if new_status == "GRACE" and event_hash is not None:
                notifications.append(
                    TickNotification(
                        vault_id=vault.id,
                        vault_title=vault.title,
                        owner_email=current_user.email,
                        owner_name=current_user.display_name,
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
        elif vault.status == "GRACE":
            vault.grace_ends_at = step_time - timedelta(seconds=1)
            new_status, event_hash = transition_vault_on_tick(db, vault, step_time)
            if new_status == "TRIGGERED" and event_hash is not None:
                notifications.append(
                    TickNotification(
                        vault_id=vault.id,
                        vault_title=vault.title,
                        owner_email=current_user.email,
                        owner_name=current_user.display_name,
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
        else:
            break

    db.commit()
    dispatch_tick_notifications(settings, notifications)
    loaded = _load_user_vault(db, current_user.id)
    return _serialize_vault(loaded, settings)


@router.post("/rotate", response_model=VaultResponse)
def rotate_vault_keys(
    payload: VaultRotateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> VaultResponse:
    """Rotate to a brand-new DEK client-side: overwrite server ciphertext, bump share_epoch, issue new trustee tokens."""
    vault = _load_user_vault(db, current_user.id, for_update=True)
    _assert_vault_editable(vault)

    if payload.expected_share_epoch != vault.share_epoch:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Stale share_epoch {payload.expected_share_epoch}; current epoch is {vault.share_epoch}",
        )

    if payload.dek_salt == vault.dek_salt or payload.wrapped_dek == vault.wrapped_dek:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Key rotation must generate a fresh DEK and fresh wrapping envelope",
        )

    existing_items = {item.id: item for item in vault.items}
    incoming_ids = {item.id for item in payload.items}
    if incoming_ids != set(existing_items.keys()):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Vault items changed before rotation completed. Reload and retry.",
        )

    now = datetime.now(timezone.utc)
    old_epoch = vault.share_epoch
    new_epoch = old_epoch + 1

    vault.threshold_m = payload.threshold_m
    vault.total_shares_n = payload.total_shares_n
    vault.share_epoch = new_epoch
    vault.wrapped_dek = payload.wrapped_dek
    vault.dek_salt = payload.dek_salt
    vault.argon2_params = payload.argon2_params

    for item_in in payload.items:
        item = existing_items[item_in.id]
        item.item_type = item_in.item_type
        item.encrypted_title = item_in.encrypted_title
        item.encrypted_payload = item_in.encrypted_payload
        item.iv = item_in.iv
        item.content_sha256 = item_in.content_sha256
        item.updated_at = now

    # Revoke old epoch trustee links and insert new epoch trustees
    db.execute(delete(Trustee).where(Trustee.vault_id == vault.id))
    db.flush()
    for trustee_in in payload.trustees:
        db.add(
            Trustee(
                vault_id=vault.id,
                name=trustee_in.name.strip(),
                email=trustee_in.email.strip().lower(),
                share_index=trustee_in.share_index,
                share_epoch=new_epoch,
                unlock_token=secrets.token_urlsafe(32),
            )
        )

    event = append_switch_event(
        db,
        vault.id,
        "KEY_ROTATED",
        {
            "old_epoch": old_epoch,
            "new_epoch": new_epoch,
            "threshold_m": payload.threshold_m,
            "total_shares_n": payload.total_shares_n,
            "items_reencrypted": len(payload.items),
        },
        created_at=now,
    )

    db.commit()
    db.expire_all()
    loaded = _load_user_vault(db, current_user.id)

    send_audit_anchor_email(
        settings,
        vault_id=loaded.id,
        kind="key_rotated",
        owner_email=current_user.email,
        owner_name=current_user.display_name,
        vault_title=loaded.title,
        next_checkin_due_at=loaded.next_checkin_due_at,
        checkin_token=loaded.checkin_token,
        head_hash=event.event_hash,
        headline=f"Vault Keys Rotated to Epoch {new_epoch}",
    )

    return _serialize_vault(loaded, settings)


@router.get("/outbox", response_model=list[OutboxEmailResponse])
def list_demo_outbox(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> list[dict]:
    """Demo-only inspection endpoint for emails captured when RESEND_API_KEY is unset."""
    if not settings.is_demo_enabled:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo email outbox is disabled in production",
        )
    vault = _load_user_vault(db, current_user.id)
    return get_vault_outbox(vault.id)


@router.get("/audit/verify", response_model=AuditVerifyResponse)
def verify_audit(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AuditVerifyResponse:
    vault = _load_user_vault(db, current_user.id)
    result = verify_vault_audit_chain(db, vault.id)
    return AuditVerifyResponse(
        valid=result.valid,
        event_count=result.event_count,
        head_hash=result.head_hash,
        broken_at_event_id=result.broken_at_event_id,
        reason=result.reason,
        events=[SwitchEventResponse.model_validate(e) for e in result.events],
    )
