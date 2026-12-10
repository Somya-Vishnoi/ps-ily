"""Phase 2 tests: new-DEK key rotation and Resend email + head-hash anchoring."""

from datetime import datetime, timedelta, timezone
import hashlib
import smtplib

from fastapi.testclient import TestClient
import httpx
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.config import Settings
from app.models import Vault
from tests.test_threat_model import _signup_and_create_vault


def test_key_rotation_bumps_epoch_overwrites_ciphertext_and_revokes_old_links(
    client: TestClient,
    db_session: Session,
) -> None:
    vault = _signup_and_create_vault(client)
    vault_id = vault["id"]
    old_item_id = vault["items"][0]["id"]
    old_unlock_token = vault["trustees"][0]["unlock_token"]

    rotated_payload_hash = hashlib.sha256(b"epoch2-new-dek-ciphertext").hexdigest()
    rotate_body = {
        "expected_share_epoch": 1,
        "threshold_m": 2,
        "total_shares_n": 3,
        "wrapped_dek": "v1.bmV3X2l2XzEyYg==.bmV3X3dyYXBwZWRfZGVr",
        "dek_salt": "bmV3X3NhbHRfMTZfYnl0ZXM=",
        "argon2_params": {
            "algorithm": "argon2id",
            "time": 3,
            "mem": 65536,
            "parallelism": 1,
            "hashLen": 32,
        },
        "trustees": [
            {"name": "Bob Updated", "email": "bob2@example.com", "share_index": 1},
            {"name": "Carol", "email": "carol@example.com", "share_index": 2},
            {"name": "Eve", "email": "eve@example.com", "share_index": 3},
        ],
        "items": [
            {
                "id": old_item_id,
                "item_type": "letter",
                "encrypted_title": "v1.ZXBvY2gyX3RpdGxlX2l2.ZXBvY2gyX3RpdGxlX2N0",
                "encrypted_payload": "ZXBvY2gyX3BheWxvYWRfY3Q=",
                "iv": "ZXBvY2gyX3BheWxvYWRfaXY=",
                "content_sha256": rotated_payload_hash,
            }
        ],
    }

    # Stale epoch rejected
    stale = dict(rotate_body, expected_share_epoch=99)
    assert client.post("/api/vault/rotate", json=stale).status_code == 409

    # Missing item rejected
    missing_items = dict(rotate_body, items=[])
    assert client.post("/api/vault/rotate", json=missing_items).status_code == 409

    # Re-using identical dek_salt rejected
    same_salt = dict(rotate_body, dek_salt=vault["dek_salt"])
    assert client.post("/api/vault/rotate", json=same_salt).status_code == 400

    # Valid rotation succeeds
    res = client.post("/api/vault/rotate", json=rotate_body)
    assert res.status_code == 200, res.text
    rotated = res.json()
    assert rotated["share_epoch"] == 2
    assert rotated["wrapped_dek"] == rotate_body["wrapped_dek"]
    assert rotated["dek_salt"] == rotate_body["dek_salt"]
    assert rotated["items"][0]["encrypted_payload"] == "ZXBvY2gyX3BheWxvYWRfY3Q="
    assert rotated["items"][0]["content_sha256"] == rotated_payload_hash
    assert [t["name"] for t in rotated["trustees"]] == ["Bob Updated", "Carol", "Eve"]
    assert all(t["share_epoch"] == 2 for t in rotated["trustees"])

    new_unlock_token = rotated["trustees"][0]["unlock_token"]
    assert new_unlock_token != old_unlock_token

    # Hash chain stays intact across KEY_ROTATED
    audit = client.get("/api/vault/audit/verify").json()
    assert audit["valid"] is True
    assert [e["event_type"] for e in audit["events"]] == ["VAULT_CREATED", "KEY_ROTATED"]

    # Trigger vault and verify old epoch 1 unlock token is revoked (404), new epoch 2 works
    assert client.post("/api/vault/simulate-tick", json={"steps": 2}).status_code == 200
    assert client.get(f"/api/unlock/{old_unlock_token}").status_code == 404
    new_unlock = client.get(f"/api/unlock/{new_unlock_token}")
    assert new_unlock.status_code == 200
    assert new_unlock.json()["share_epoch"] == 2

    # Rotation is forbidden once TRIGGERED
    assert client.post("/api/vault/rotate", json=dict(rotate_body, expected_share_epoch=2)).status_code == 409

    # Sanity check DB state matches
    db_vault = db_session.scalars(select(Vault).where(Vault.id == vault_id)).one()
    assert db_vault.share_epoch == 2


def test_resend_api_receives_checkin_head_hash_and_switch_emails(
    client: TestClient,
    db_session: Session,
    test_settings: Settings,
    monkeypatch,
) -> None:
    sent_requests: list[dict] = []

    class FakeResponse:
        def raise_for_status(self) -> None:
            return None

        def json(self) -> dict:
            return {"id": f"re_msg_{len(sent_requests)}"}

    def fake_httpx_post(url: str, *, headers: dict, json: dict, timeout: float):
        sent_requests.append({"url": url, "headers": headers, "json": json, "timeout": timeout})
        return FakeResponse()

    monkeypatch.setattr(httpx, "post", fake_httpx_post)
    test_settings.resend_api_key = "re_test_key_12345"
    test_settings.email_mode = "resend"

    vault = _signup_and_create_vault(client)
    vault_id = vault["id"]

    # 1. Vault creation sent genesis head_hash anchor email
    assert len(sent_requests) == 1
    assert sent_requests[0]["headers"]["Authorization"] == "Bearer re_test_key_12345"
    assert sent_requests[0]["json"]["to"] == ["owner@example.com"]
    assert vault["head_hash"] in sent_requests[0]["json"]["text"]

    # 2. Check-in sends rotated link + new head_hash anchor to owner
    confirm = client.post("/api/checkin/confirm", json={"token": vault["checkin_token"]})
    assert confirm.status_code == 200
    head_after_checkin = confirm.json()["head_event_hash"]

    assert len(sent_requests) == 2
    checkin_email = sent_requests[1]["json"]
    assert checkin_email["to"] == ["owner@example.com"]
    assert head_after_checkin in checkin_email["text"]
    assert head_after_checkin in checkin_email["html"]

    # 3. Cron tick -> GRACE sends owner warning + secondary escalation (with no checkin token!)
    db_session.execute(
        update(Vault)
        .where(Vault.id == vault_id)
        .values(next_checkin_due_at=datetime.now(timezone.utc) - timedelta(hours=1))
    )
    db_session.commit()
    client.post(
        "/api/cron/tick",
        headers={"Authorization": f"Bearer {test_settings.cron_secret}"},
    )

    assert len(sent_requests) == 4
    recipients = {req["json"]["to"][0]: req["json"] for req in sent_requests[2:4]}
    assert "owner@example.com" in recipients
    assert "backup@example.com" in recipients
    assert "/checkin?t=" not in recipients["backup@example.com"]["text"]

    # 4. Cron tick -> TRIGGERED sends unlock links to all 3 trustees
    db_session.execute(
        update(Vault)
        .where(Vault.id == vault_id)
        .values(grace_ends_at=datetime.now(timezone.utc) - timedelta(hours=1))
    )
    db_session.commit()
    client.post(
        "/api/cron/tick",
        headers={"Authorization": f"Bearer {test_settings.cron_secret}"},
    )

    assert len(sent_requests) == 7
    trustee_recipients = {req["json"]["to"][0] for req in sent_requests[4:7]}
    assert trustee_recipients == {"bob@example.com", "carol@example.com", "dave@example.com"}

    # Demo outbox endpoint lists captured emails in non-prod and blocks in prod
    outbox_res = client.get("/api/vault/outbox")
    assert outbox_res.status_code == 200
    assert len(outbox_res.json()) == 7

    test_settings.environment = "production"
    assert client.get("/api/vault/outbox").status_code == 403
    test_settings.environment = "test"


def test_smtp_delivery_sends_to_arbitrary_recipient(
    client: TestClient,
    test_settings: Settings,
    monkeypatch,
) -> None:
    sent_messages: list = []

    class FakeSMTP:
        def __init__(self, host: str, port: int, timeout: float = 10) -> None:
            self.host = host
            self.port = port

        def __enter__(self):
            return self

        def __exit__(self, *args) -> None:
            return None

        def starttls(self) -> None:
            return None

        def login(self, user: str, password: str) -> None:
            assert user == "somyavishnoi32@gmail.com"
            assert password == "app-password-123"

        def send_message(self, msg) -> None:
            sent_messages.append(msg)

    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)
    test_settings.email_mode = "smtp"
    test_settings.smtp_host = "smtp.gmail.com"
    test_settings.smtp_port = 587
    test_settings.smtp_user = "somyavishnoi32@gmail.com"
    test_settings.smtp_password = "app-password-123"

    vault = _signup_and_create_vault(client)
    assert len(sent_messages) == 1
    assert sent_messages[0]["To"] == "owner@example.com"
    assert vault["head_hash"] in sent_messages[0].get_body(preferencelist=("plain",)).get_content()
