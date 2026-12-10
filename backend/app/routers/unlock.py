"""Server-gated trustee unlock routes."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Trustee, Vault
from app.schemas import UnlockCompleteResponse, UnlockItemResponse, UnlockPayloadResponse
from app.switch import append_switch_event

router = APIRouter(prefix="/api/unlock", tags=["unlock"])


def _load_trustee_and_vault(db: Session, unlock_token: str, for_update: bool = False) -> tuple[Trustee, Vault]:
    trustee = db.scalars(select(Trustee).where(Trustee.unlock_token == unlock_token)).first()
    if trustee is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Recovery link not found",
        )

    stmt = (
        select(Vault)
        .where(Vault.id == trustee.vault_id)
        .options(selectinload(Vault.items))
    )
    if for_update:
        stmt = stmt.with_for_update()

    vault = db.scalars(stmt).first()
    if vault is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vault not found")

    if trustee.share_epoch != vault.share_epoch:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This recovery link was superseded by a key rotation.",
        )

    if vault.status not in ("TRIGGERED", "UNLOCKED"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This vault is still protected. Access is only released after the owner's switch triggers.",
        )

    return trustee, vault


@router.get("/{unlock_token}", response_model=UnlockPayloadResponse)
def get_unlock_payload(unlock_token: str, db: Session = Depends(get_db)) -> UnlockPayloadResponse:
    """Return encrypted vault items and public threshold metadata once TRIGGERED/UNLOCKED.

    Never returns wrapped_dek, dek_salt, argon2_params, checkin_token, or any Shamir share.
    """
    trustee, vault = _load_trustee_and_vault(db, unlock_token)
    return UnlockPayloadResponse(
        vault_id=vault.id,
        vault_title=vault.title,
        status=vault.status,
        threshold_m=vault.threshold_m,
        total_shares_n=vault.total_shares_n,
        share_epoch=vault.share_epoch,
        triggered_at=vault.triggered_at,
        trustee_name=trustee.name,
        trustee_share_index=trustee.share_index,
        items=[UnlockItemResponse.model_validate(item) for item in vault.items],
    )


@router.post("/{unlock_token}/complete", response_model=UnlockCompleteResponse)
def complete_unlock(unlock_token: str, db: Session = Depends(get_db)) -> UnlockCompleteResponse:
    """Record that trustees decrypted the vault and transition TRIGGERED -> UNLOCKED idempotently."""
    trustee, vault = _load_trustee_and_vault(db, unlock_token, for_update=True)

    if vault.status == "TRIGGERED":
        now = datetime.now(timezone.utc)
        vault.status = "UNLOCKED"
        append_switch_event(
            db,
            vault.id,
            "UNLOCKED",
            {
                "trustee_id": str(trustee.id),
                "share_index": trustee.share_index,
            },
            created_at=now,
        )
        db.commit()

    return UnlockCompleteResponse(ok=True, status=vault.status)
