"""Additional API flow, authorization, and edge-case tests."""

from datetime import datetime, timedelta, timezone
import hashlib

from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.config import Settings
from app.main import create_app
from app.models import User, Vault


def test_auth_signup_login_logout_and_scrypt_storage(
    client: TestClient,
    db_session: Session,
) -> None:
    signup = client.post(
        "/api/auth/signup",
        json={
            "email": "User@Example.COM",
            "display_name": "Test User",
            "password": "my-account-password-123",
        },
    )
    assert signup.status_code == 201
    assert signup.json()["email"] == "user@example.com"

    # Duplicate email fails
    dup = client.post(
        "/api/auth/signup",
        json={
            "email": "user@example.com",
            "display_name": "Dup",
            "password": "my-account-password-123",
        },
    )
    assert dup.status_code == 409

    # Stored password uses scrypt, never plaintext
    user = db_session.scalars(select(User).where(User.email == "user@example.com")).one()
    assert user.password_hash.startswith("scrypt$")
    assert "my-account-password-123" not in user.password_hash

    assert client.get("/api/auth/me").status_code == 200
    assert client.post("/api/auth/logout").status_code == 200
    assert client.get("/api/auth/me").status_code == 401

    bad_login = client.post(
        "/api/auth/login",
        json={"email": "user@example.com", "password": "wrong-password"},
    )
    assert bad_login.status_code == 401

    ok_login = client.post(
        "/api/auth/login",
        json={"email": "user@example.com", "password": "my-account-password-123"},
    )
    assert ok_login.status_code == 200
    assert client.get("/api/auth/me").status_code == 200


def test_vault_rejects_plaintext_or_share_fields_and_invalid_threshold(client: TestClient) -> None:
    client.post(
        "/api/auth/signup",
        json={
            "email": "zk@example.com",
            "display_name": "ZK Owner",
            "password": "StrongAccountPassword!99",
        },
    )

    base_payload = {
        "title": "ZK Vault",
        "checkin_interval_days": 7,
        "grace_period_days": 3,
        "threshold_m": 2,
        "total_shares_n": 3,
        "wrapped_dek": "v1.aXY=.Y3Q=",
        "dek_salt": "c2FsdA==",
        "argon2_params": {"algorithm": "argon2id", "time": 3, "mem": 65536, "parallelism": 1, "hashLen": 32},
        "trustees": [
            {"name": "T1", "email": "t1@example.com", "share_index": 1},
            {"name": "T2", "email": "t2@example.com", "share_index": 2},
            {"name": "T3", "email": "t3@example.com", "share_index": 3},
        ],
    }

    # Extra secret field rejected (extra="forbid")
    with_secret = dict(base_payload, dek="raw-secret-key")
    assert client.post("/api/vault", json=with_secret).status_code == 422

    # Threshold M < 2 rejected
    low_m = dict(base_payload, threshold_m=1)
    assert client.post("/api/vault", json=low_m).status_code == 422

    # M > N rejected
    high_m = dict(base_payload, threshold_m=4)
    assert client.post("/api/vault", json=high_m).status_code == 422


def test_items_crud_and_cross_user_isolation(client: TestClient) -> None:
    # Owner A creates vault + item
    client.post(
        "/api/auth/signup",
        json={"email": "a@example.com", "display_name": "A", "password": "PasswordOne123!"},
    )
    client.post(
        "/api/vault",
        json={
            "title": "Vault A",
            "checkin_interval_days": 10,
            "grace_period_days": 3,
            "threshold_m": 2,
            "total_shares_n": 2,
            "wrapped_dek": "v1.aXY=.Y3Q=",
            "dek_salt": "c2FsdA==",
            "argon2_params": {"algorithm": "argon2id", "time": 3, "mem": 65536, "parallelism": 1, "hashLen": 32},
            "trustees": [
                {"name": "T1", "email": "t1@example.com", "share_index": 1},
                {"name": "T2", "email": "t2@example.com", "share_index": 2},
            ],
        },
    )

    item_res = client.post(
        "/api/vault/items",
        json={
            "item_type": "instruction",
            "encrypted_title": "v1.aXY=.dDE=",
            "encrypted_payload": "cDE=",
            "iv": "aXYx",
            "content_sha256": hashlib.sha256(b"p1").hexdigest(),
        },
    )
    assert item_res.status_code == 201
    item_id = item_res.json()["id"]

    upd_res = client.put(
        f"/api/vault/items/{item_id}",
        json={
            "item_type": "letter",
            "encrypted_title": "v1.aXY=.dDI=",
            "encrypted_payload": "cDI=",
            "iv": "aXYy",
            "content_sha256": hashlib.sha256(b"p2").hexdigest(),
        },
    )
    assert upd_res.status_code == 200
    assert upd_res.json()["item_type"] == "letter"

    # Owner B signs up and tries to mutate Owner A's item
    client.post("/api/auth/logout")
    client.post(
        "/api/auth/signup",
        json={"email": "b@example.com", "display_name": "B", "password": "PasswordTwo123!"},
    )
    client.post(
        "/api/vault",
        json={
            "title": "Vault B",
            "checkin_interval_days": 10,
            "grace_period_days": 3,
            "threshold_m": 2,
            "total_shares_n": 2,
            "wrapped_dek": "v1.aXY=.Y3Q=",
            "dek_salt": "c2FsdA==",
            "argon2_params": {"algorithm": "argon2id", "time": 3, "mem": 65536, "parallelism": 1, "hashLen": 32},
            "trustees": [
                {"name": "T1", "email": "t1@example.com", "share_index": 1},
                {"name": "T2", "email": "t2@example.com", "share_index": 2},
            ],
        },
    )

    assert client.delete(f"/api/vault/items/{item_id}").status_code == 404
    assert (
        client.put(
            f"/api/vault/items/{item_id}",
            json={
                "item_type": "letter",
                "encrypted_title": "v1.aXY=.dDM=",
                "encrypted_payload": "cDM=",
                "iv": "aXYz",
                "content_sha256": hashlib.sha256(b"p3").hexdigest(),
            },
        ).status_code
        == 404
    )


def test_paused_vault_ignored_by_cron_and_simulate_disabled_in_prod(
    client: TestClient,
    db_session: Session,
    test_settings: Settings,
) -> None:
    client.post(
        "/api/auth/signup",
        json={"email": "p@example.com", "display_name": "P", "password": "PasswordPause123!"},
    )
    vault = client.post(
        "/api/vault",
        json={
            "title": "Paused Vault",
            "checkin_interval_days": 5,
            "grace_period_days": 2,
            "threshold_m": 2,
            "total_shares_n": 2,
            "wrapped_dek": "v1.aXY=.Y3Q=",
            "dek_salt": "c2FsdA==",
            "argon2_params": {"algorithm": "argon2id", "time": 3, "mem": 65536, "parallelism": 1, "hashLen": 32},
            "trustees": [
                {"name": "T1", "email": "t1@example.com", "share_index": 1},
                {"name": "T2", "email": "t2@example.com", "share_index": 2},
            ],
        },
    ).json()

    assert client.post("/api/vault/pause").json()["status"] == "PAUSED"
    db_session.execute(
        update(Vault)
        .where(Vault.id == vault["id"])
        .values(next_checkin_due_at=datetime.now(timezone.utc) - timedelta(days=20))
    )
    db_session.commit()

    tick = client.post(
        "/api/cron/tick",
        headers={"Authorization": f"Bearer {test_settings.cron_secret}"},
    ).json()
    assert tick["transitioned_to_grace"] == []
    assert tick["transitioned_to_triggered"] == []

    # Simulate tick disabled when environment == production
    test_settings.environment = "production"
    assert client.post("/api/vault/simulate-tick", json={"steps": 1}).status_code == 403
    test_settings.environment = "test"
