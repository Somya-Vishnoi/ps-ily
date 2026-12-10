"""Pydantic request and response schemas."""

from datetime import datetime
from typing import Literal
import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator


class SignupRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr
    display_name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=8, max_length=256)


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr
    password: str = Field(min_length=1, max_length=256)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    display_name: str
    created_at: datetime


class TrusteeCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    share_index: int = Field(ge=1, le=255)


class VaultItemCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    item_type: Literal["letter", "instruction"]
    encrypted_title: str = Field(min_length=1)
    encrypted_payload: str = Field(min_length=1)
    iv: str = Field(min_length=1, max_length=128)
    content_sha256: str = Field(pattern=r"^[0-9a-f]{64}$")


class VaultItemUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    item_type: Literal["letter", "instruction"]
    encrypted_title: str = Field(min_length=1)
    encrypted_payload: str = Field(min_length=1)
    iv: str = Field(min_length=1, max_length=128)
    content_sha256: str = Field(pattern=r"^[0-9a-f]{64}$")


class VaultItemRotate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: uuid.UUID
    item_type: Literal["letter", "instruction"]
    encrypted_title: str = Field(min_length=1)
    encrypted_payload: str = Field(min_length=1)
    iv: str = Field(min_length=1, max_length=128)
    content_sha256: str = Field(pattern=r"^[0-9a-f]{64}$")


class VaultRotateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    expected_share_epoch: int = Field(ge=1)
    threshold_m: int = Field(ge=2, le=20)
    total_shares_n: int = Field(ge=2, le=20)
    wrapped_dek: str = Field(min_length=1)
    dek_salt: str = Field(min_length=1, max_length=255)
    argon2_params: dict
    trustees: list[TrusteeCreate]
    items: list[VaultItemRotate]

    @model_validator(mode="after")
    def validate_rotation_payload(self) -> "VaultRotateRequest":
        if self.threshold_m > self.total_shares_n:
            raise ValueError("threshold_m must be less than or equal to total_shares_n")
        if len(self.trustees) != self.total_shares_n:
            raise ValueError("trustees count must equal total_shares_n")
        indices = sorted(t.share_index for t in self.trustees)
        expected = list(range(1, self.total_shares_n + 1))
        if indices != expected:
            raise ValueError(f"trustees share_index values must cover 1..{self.total_shares_n} uniquely")
        item_ids = [item.id for item in self.items]
        if len(item_ids) != len(set(item_ids)):
            raise ValueError("items list contains duplicate item IDs")
        return self


class OutboxEmailResponse(BaseModel):
    id: str
    vault_id: str
    kind: str
    recipient: str
    subject: str
    text_body: str
    html_body: str
    head_hash: str | None
    status: str
    provider_id: str | None
    error: str | None
    sent_at: str


class VaultCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=200)
    checkin_interval_days: int = Field(ge=1, le=3650)
    grace_period_days: int = Field(ge=1, le=365)
    threshold_m: int = Field(ge=2, le=20)
    total_shares_n: int = Field(ge=2, le=20)
    wrapped_dek: str = Field(min_length=1)
    dek_salt: str = Field(min_length=1, max_length=255)
    argon2_params: dict
    secondary_contact_email: EmailStr | None = None
    trustees: list[TrusteeCreate]
    items: list[VaultItemCreate] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_threshold_and_trustees(self) -> "VaultCreate":
        if self.threshold_m > self.total_shares_n:
            raise ValueError("threshold_m must be less than or equal to total_shares_n")
        if len(self.trustees) != self.total_shares_n:
            raise ValueError("trustees count must equal total_shares_n")
        indices = sorted(t.share_index for t in self.trustees)
        expected = list(range(1, self.total_shares_n + 1))
        if indices != expected:
            raise ValueError(f"trustees share_index values must cover 1..{self.total_shares_n} uniquely")
        return self


class TrusteeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    email: str
    share_index: int
    share_epoch: int
    unlock_token: str
    notified_at: datetime | None


class VaultItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    vault_id: uuid.UUID
    item_type: str
    encrypted_title: str
    encrypted_payload: str
    iv: str
    content_sha256: str
    created_at: datetime
    updated_at: datetime


class SwitchEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    vault_id: uuid.UUID
    event_type: str
    payload_json: str
    prev_hash: str
    event_hash: str
    created_at: datetime


class VaultResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    title: str
    status: str
    checkin_interval_days: int
    grace_period_days: int
    last_checkin_at: datetime
    next_checkin_due_at: datetime
    grace_ends_at: datetime | None
    triggered_at: datetime | None
    threshold_m: int
    total_shares_n: int
    share_epoch: int
    wrapped_dek: str
    dek_salt: str
    argon2_params: dict
    checkin_token: str
    secondary_contact_email: str | None
    created_at: datetime
    trustees: list[TrusteeResponse]
    items: list[VaultItemResponse]
    switch_events: list[SwitchEventResponse]
    head_hash: str | None
    demo_mode_enabled: bool


class CheckinStatusResponse(BaseModel):
    vault_title: str
    status: str
    last_checkin_at: datetime
    next_checkin_due_at: datetime
    grace_ends_at: datetime | None
    triggered_at: datetime | None
    checkin_interval_days: int
    grace_period_days: int
    can_confirm: bool


class CheckinConfirmRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: str = Field(min_length=1, max_length=256)


class CheckinConfirmResponse(BaseModel):
    ok: bool
    status: str
    last_checkin_at: datetime
    next_checkin_due_at: datetime
    head_event_hash: str


class CronTickResponse(BaseModel):
    checked: int
    transitioned_to_grace: list[str]
    transitioned_to_triggered: list[str]


class SimulateTickRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    steps: int = Field(default=1, ge=1, le=2)


class AuditVerifyResponse(BaseModel):
    valid: bool
    event_count: int
    head_hash: str | None
    broken_at_event_id: int | None
    reason: str | None
    events: list[SwitchEventResponse]


class UnlockItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    item_type: str
    encrypted_title: str
    encrypted_payload: str
    iv: str
    content_sha256: str
    created_at: datetime
    updated_at: datetime


class UnlockPayloadResponse(BaseModel):
    vault_id: uuid.UUID
    vault_title: str
    status: str
    threshold_m: int
    total_shares_n: int
    share_epoch: int
    triggered_at: datetime | None
    trustee_name: str
    trustee_share_index: int
    items: list[UnlockItemResponse]


class UnlockCompleteResponse(BaseModel):
    ok: bool
    status: str
