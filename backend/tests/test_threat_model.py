"""Threat-model verification tests required by SPEC.md and THREATMODEL.md."""

from datetime import datetime, timedelta, timezone
import hashlib

from fastapi.testclient import TestClient
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from app.config import Settings
from app.models import SwitchEvent, Vault


def _signup_and_create_vault(client: TestClient) -> dict:
    res = client.post(
        "/api/auth/signup",
        json={
            "email": "owner@example.com",
            "display_name": "Alice Owner",
            "password": "StrongAccountPassword!99",
        },
    )
    assert res.status_code == 201, res.text

    payload = {
        "title": "Alice Legacy Vault",
        "checkin_interval_days": 14,
        "grace_period_days": 5,
        "threshold_m": 2,
        "total_shares_n": 3,
        "wrapped_dek": "v1.aXYxMjM0NTY3ODkw.Y2lwaGVydGV4dF9kZWs=",
        "dek_salt": "c2FsdF8xNl9ieXRlc18xMjM=",
        "argon2_params": {
            "algorithm": "argon2id",
            "time": 3,
            "mem": 65536,
            "parallelism": 1,
            "hashLen": 32,
        },
        "secondary_contact_email": "backup@example.com",
        "trustees": [
            {"name": "Bob", "email": "bob@example.com", "share_index": 1},
            {"name": "Carol", "email": "carol@example.com", "share_index": 2},
            {"name": "Dave", "email": "dave@example.com", "share_index": 3},
        ],
        "items": [
            {
                "item_type": "letter",
                "encrypted_title": "v1.dGl0bGVfaXY=.ZW5jX3RpdGxl",
                "encrypted_payload": "ZW5jX3BheWxvYWRfY2lwaGVydGV4dA==",
                "iv": "cGF5bG9hZF9pdl8xMmI=",
                "content_sha256": hashlib.sha256(b"sample-cipher-blob").hexdigest(),
            }
        ],
    }
    vault_res = client.post("/api/vault", json=payload)
    assert vault_res.status_code == 201, vault_res.text
    return vault_res.json()


def test_get_checkin_does_not_reset_timer_and_post_confirm_resets_and_rotates_token(
    client: TestClient,
    db_session: Session,
) -> None:
    """Bot-scanner protection: GET /api/checkin/{token} is read-only; POST /confirm mutates & rotates."""
    vault = _signup_and_create_vault(client)
    original_token = vault["checkin_token"]
    vault_id = vault["id"]

    # Put vault into GRACE with older timestamps so a reset is unmistakable
    past_checkin = datetime.now(timezone.utc) - timedelta(days=15)
    past_due = datetime.now(timezone.utc) - timedelta(days=1)
    grace_end = datetime.now(timezone.utc) + timedelta(days=4)
    db_session.execute(
        update(Vault)
        .where(Vault.id == vault_id)
        .values(
            status="GRACE",
            last_checkin_at=past_checkin,
            next_checkin_due_at=past_due,
            grace_ends_at=grace_end,
        )
    )
    db_session.commit()

    # Simulate email scanner pre-fetching GET multiple times
    for _ in range(3):
        get_res = client.get(f"/api/checkin/{original_token}")
        assert get_res.status_code == 200
        body = get_res.json()
        assert body["status"] == "GRACE"
        assert body["can_confirm"] is True

    db_session.expire_all()
    vault_after_gets = db_session.scalars(select(Vault).where(Vault.id == vault_id)).one()
    assert vault_after_gets.status == "GRACE"
    assert vault_after_gets.checkin_token == original_token
    assert vault_after_gets.last_checkin_at == past_checkin
    assert vault_after_gets.next_checkin_due_at == past_due
    assert vault_after_gets.grace_ends_at == grace_end

    # Explicit user POST confirmation resets timer, clears grace, and rotates token
    confirm_res = client.post("/api/checkin/confirm", json={"token": original_token})
    assert confirm_res.status_code == 200, confirm_res.text
    confirm_body = confirm_res.json()
    assert confirm_body["ok"] is True
    assert confirm_body["status"] == "ACTIVE"

    db_session.expire_all()
    vault_after_post = db_session.scalars(select(Vault).where(Vault.id == vault_id)).one()
    assert vault_after_post.status == "ACTIVE"
    assert vault_after_post.grace_ends_at is None
    assert vault_after_post.last_checkin_at > past_checkin
    assert vault_after_post.next_checkin_due_at > datetime.now(timezone.utc) + timedelta(days=13)
    assert vault_after_post.checkin_token != original_token

    # Replaying the single-use old token must fail with 404
    replay_get = client.get(f"/api/checkin/{original_token}")
    assert replay_get.status_code == 404
    replay_post = client.post("/api/checkin/confirm", json={"token": original_token})
    assert replay_post.status_code == 404


def test_unlock_gate_returns_403_before_triggered_and_succeeds_after_triggered(
    client: TestClient,
    db_session: Session,
    test_settings: Settings,
) -> None:
    """Server gate blocks trustee ciphertext fetch in ACTIVE/GRACE/PAUSED and allows in TRIGGERED/UNLOCKED."""
    vault = _signup_and_create_vault(client)
    unlock_token = vault["trustees"][0]["unlock_token"]
    vault_id = vault["id"]

    # 1. ACTIVE -> 403
    assert client.get(f"/api/unlock/{unlock_token}").status_code == 403
    assert client.post(f"/api/unlock/{unlock_token}/complete").status_code == 403

    # 2. PAUSED -> 403
    assert client.post("/api/vault/pause").status_code == 200
    assert client.get(f"/api/unlock/{unlock_token}").status_code == 403
    assert client.post("/api/vault/resume").status_code == 200

    # 3. GRACE -> 403
    db_session.execute(
        update(Vault)
        .where(Vault.id == vault_id)
        .values(next_checkin_due_at=datetime.now(timezone.utc) - timedelta(hours=1))
    )
    db_session.commit()
    tick1 = client.post(
        "/api/cron/tick",
        headers={"Authorization": f"Bearer {test_settings.cron_secret}"},
    )
    assert tick1.status_code == 200
    assert tick1.json()["transitioned_to_grace"] == [vault_id]
    assert client.get(f"/api/unlock/{unlock_token}").status_code == 403

    # 4. TRIGGERED -> 200 with ciphertext only (no wrapped_dek/salt/checkin_token)
    db_session.execute(
        update(Vault)
        .where(Vault.id == vault_id)
        .values(grace_ends_at=datetime.now(timezone.utc) - timedelta(hours=1))
    )
    db_session.commit()
    tick2 = client.post(
        "/api/cron/tick",
        headers={"Authorization": f"Bearer {test_settings.cron_secret}"},
    )
    assert tick2.status_code == 200
    assert tick2.json()["transitioned_to_triggered"] == [vault_id]

    unlock_res = client.get(f"/api/unlock/{unlock_token}")
    assert unlock_res.status_code == 200, unlock_res.text
    unlock_body = unlock_res.json()
    assert unlock_body["status"] == "TRIGGERED"
    assert unlock_body["threshold_m"] == 2
    assert unlock_body["total_shares_n"] == 3
    assert len(unlock_body["items"]) == 1
    assert "wrapped_dek" not in unlock_body
    assert "dek_salt" not in unlock_body
    assert "checkin_token" not in unlock_body

    # 5. Complete unlock -> UNLOCKED (idempotent)
    complete_res = client.post(f"/api/unlock/{unlock_token}/complete")
    assert complete_res.status_code == 200
    assert complete_res.json() == {"ok": True, "status": "UNLOCKED"}

    complete_again = client.post(f"/api/unlock/{unlock_token}/complete")
    assert complete_again.status_code == 200
    assert complete_again.json() == {"ok": True, "status": "UNLOCKED"}


def test_cron_tick_requires_secret_and_is_idempotent(
    client: TestClient,
    db_session: Session,
    test_settings: Settings,
) -> None:
    """POST /api/cron/tick rejects bad/missing tokens and never duplicates GRACE_STARTED or TRIGGERED."""
    vault = _signup_and_create_vault(client)
    vault_id = vault["id"]

    # Auth enforcement
    assert client.post("/api/cron/tick").status_code == 401
    assert (
        client.post(
            "/api/cron/tick",
            headers={"Authorization": "Bearer wrong-secret"},
        ).status_code
        == 401
    )

    headers = {"Authorization": f"Bearer {test_settings.cron_secret}"}

    # Not due yet -> no transition
    t0 = client.post("/api/cron/tick", headers=headers)
    assert t0.status_code == 200
    assert t0.json()["transitioned_to_grace"] == []
    assert t0.json()["transitioned_to_triggered"] == []

    # Make check-in overdue
    db_session.execute(
        update(Vault)
        .where(Vault.id == vault_id)
        .values(next_checkin_due_at=datetime.now(timezone.utc) - timedelta(minutes=10))
    )
    db_session.commit()

    # First overdue tick -> GRACE
    t1 = client.post("/api/cron/tick", headers=headers)
    assert t1.status_code == 200
    assert t1.json()["transitioned_to_grace"] == [vault_id]
    assert t1.json()["transitioned_to_triggered"] == []

    # Repeated tick while still in grace -> no-op
    t2 = client.post("/api/cron/tick", headers=headers)
    assert t2.status_code == 200
    assert t2.json()["transitioned_to_grace"] == []
    assert t2.json()["transitioned_to_triggered"] == []

    # Expire grace window
    db_session.execute(
        update(Vault)
        .where(Vault.id == vault_id)
        .values(grace_ends_at=datetime.now(timezone.utc) - timedelta(minutes=5))
    )
    db_session.commit()

    # First post-grace tick -> TRIGGERED
    t3 = client.post("/api/cron/tick", headers=headers)
    assert t3.status_code == 200
    assert t3.json()["transitioned_to_grace"] == []
    assert t3.json()["transitioned_to_triggered"] == [vault_id]

    # Repeated tick after triggered -> no-op
    t4 = client.post("/api/cron/tick", headers=headers)
    assert t4.status_code == 200
    assert t4.json()["transitioned_to_grace"] == []
    assert t4.json()["transitioned_to_triggered"] == []

    events = list(
        db_session.scalars(
            select(SwitchEvent)
            .where(SwitchEvent.vault_id == vault_id)
            .order_by(SwitchEvent.id.asc())
        ).all()
    )
    event_types = [e.event_type for e in events]
    assert event_types == ["VAULT_CREATED", "GRACE_STARTED", "TRIGGERED"]


def test_audit_hash_chain_detects_tampering(
    client: TestClient,
    db_session: Session,
) -> None:
    """GET /api/vault/audit/verify detects row payload alteration, hash alteration, and row deletion."""
    vault = _signup_and_create_vault(client)
    vault_id = vault["id"]
    token = vault["checkin_token"]

    # Create multiple events: VAULT_CREATED -> GRACE_STARTED -> CHECKIN -> GRACE_STARTED -> TRIGGERED
    assert client.post("/api/vault/simulate-tick", json={"steps": 1}).status_code == 200
    assert client.post("/api/checkin/confirm", json={"token": token}).status_code == 200
    assert client.post("/api/vault/simulate-tick", json={"steps": 2}).status_code == 200

    verify_ok = client.get("/api/vault/audit/verify")
    assert verify_ok.status_code == 200
    ok_body = verify_ok.json()
    assert ok_body["valid"] is True
    assert ok_body["event_count"] == 5
    assert ok_body["broken_at_event_id"] is None

    events = ok_body["events"]
    middle_event_id = events[2]["id"]
    original_payload = events[2]["payload_json"]

    # 1. Tamper payload_json on middle row -> must detect on that row
    db_session.execute(
        update(SwitchEvent)
        .where(SwitchEvent.id == middle_event_id)
        .values(payload_json='{"tampered":true}')
    )
    db_session.commit()

    verify_payload_tamper = client.get("/api/vault/audit/verify").json()
    assert verify_payload_tamper["valid"] is False
    assert verify_payload_tamper["broken_at_event_id"] == middle_event_id

    # Restore payload, then tamper event_type -> must detect
    db_session.execute(
        update(SwitchEvent)
        .where(SwitchEvent.id == middle_event_id)
        .values(payload_json=original_payload, event_type="TRIGGERED")
    )
    db_session.commit()

    verify_type_tamper = client.get("/api/vault/audit/verify").json()
    assert verify_type_tamper["valid"] is False
    assert verify_type_tamper["broken_at_event_id"] == middle_event_id

    # Restore event_type, then delete middle row -> must detect prev_hash break at next row
    db_session.execute(
        update(SwitchEvent)
        .where(SwitchEvent.id == middle_event_id)
        .values(event_type=events[2]["event_type"])
    )
    db_session.commit()
    assert client.get("/api/vault/audit/verify").json()["valid"] is True

    db_session.execute(delete(SwitchEvent).where(SwitchEvent.id == middle_event_id))
    db_session.commit()

    verify_delete = client.get("/api/vault/audit/verify").json()
    assert verify_delete["valid"] is False
    assert verify_delete["broken_at_event_id"] == events[3]["id"]
    assert verify_delete["vault_id" if False else "event_count"] == 4
