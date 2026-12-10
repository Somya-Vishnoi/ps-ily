"""Cron endpoint for advancing overdue dead-man's switches."""

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.database import get_db
from app.email_service import dispatch_tick_notifications
from app.schemas import CronTickResponse
from app.security import verify_bearer_secret
from app.switch import run_switch_tick

router = APIRouter(prefix="/api/cron", tags=["cron"])


@router.api_route("/tick", methods=["POST", "GET"], response_model=CronTickResponse)
def cron_tick(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> CronTickResponse:
    if not verify_bearer_secret(authorization, settings.cron_secret):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid cron authorization token",
        )

    result = run_switch_tick(db)
    dispatch_tick_notifications(settings, result["notifications"])
    return CronTickResponse(
        checked=result["checked"],
        transitioned_to_grace=result["transitioned_to_grace"],
        transitioned_to_triggered=result["transitioned_to_triggered"],
    )
