# P.S. ily — Build Specification

Read `THREATMODEL.md` and `README.md` alongside this spec before coding.

## Language & UX Preferences
- User may type in English or Devanagari-transliterated English; **always reply in English only (English script)**.
- Keep UI calm, clear, and accessible for non-technical trustees (no raw crypto jargon on the unlock screen) + display a clear disclaimer: *"Not a legal will / not legally binding."*

## Phase 1 Scope (Core MVP)
1. **Backend (`backend/` — FastAPI + SQLAlchemy + Alembic + PostgreSQL + Pytest)**
   - **Models:**
     - `users`: `id`, `email`, `display_name`, `password_hash` (`scrypt`), `created_at`
     - `vaults`: `id`, `user_id`, `title`, `status` (`ACTIVE` | `GRACE` | `TRIGGERED` | `UNLOCKED` | `PAUSED`), `checkin_interval_days`, `grace_period_days`, `last_checkin_at`, `next_checkin_due_at`, `grace_ends_at`, `triggered_at`, `threshold_m`, `total_shares_n`, `share_epoch`, `wrapped_dek`, `dek_salt`, `argon2_params`, `checkin_token`, `secondary_contact_email`, `created_at`
     - `vault_items`: `id`, `vault_id`, `item_type` (`letter` | `instruction`), `encrypted_title`, `encrypted_payload`, `iv`, `content_sha256`, `created_at`, `updated_at`
     - `trustees`: `id`, `vault_id`, `name`, `email`, `share_index`, `share_epoch`, `unlock_token`, `notified_at`
     - `switch_events`: `id`, `vault_id`, `event_type`, `payload_json`, `prev_hash`, `event_hash` (`SHA256(prev_hash || vault_id || event_type || timestamp || payload_json)`), `created_at`
   - **Key Endpoints:**
     - Auth: `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
     - Vault & Items: `POST /api/vault`, `GET /api/vault`, `POST /api/vault/items`, `PUT /api/vault/items/{id}`, `DELETE /api/vault/items/{id}`
     - Check-in (Bot-Scanner Safe): `GET /api/checkin/{token}` (read-only status, zero mutation), `POST /api/checkin/confirm` (resets timer to `ACTIVE`, rotates `checkin_token`, appends hash-chained `CHECKIN` event)
     - Switch Cron & Demo Simulation: `POST /api/cron/tick` (`CRON_SECRET` Bearer protected, idempotent `ACTIVE -> GRACE -> TRIGGERED`), `POST /api/vault/simulate-tick` (demo/test fast-forward for non-prod/demo mode), `GET /api/vault/audit/verify` (verifies `switch_events` SHA-256 hash chain)
     - Trustee Unlock (Server-Gated): `GET /api/unlock/{unlock_token}` (returns `403` unless `vault.status in ('TRIGGERED', 'UNLOCKED')`; returns encrypted items + vault metadata, never keys/shares), `POST /api/unlock/{unlock_token}/complete` (marks `UNLOCKED`, logs `UNLOCKED` event)
   - **Pytest Threat-Model Suite:**
     - `GET /api/checkin/{token}` does NOT reset timer; `POST /api/checkin/confirm` DOES reset timer & rotate token.
     - `GET /api/unlock/{token}` returns `403` before `TRIGGERED`, succeeds after `TRIGGERED`.
     - `POST /api/cron/tick` is idempotent (re-running doesn't duplicate `GRACE_STARTED` or `TRIGGERED` events).
     - Hash chain verifier detects manual tampering of any `switch_events` row.

2. **Frontend (`frontend/` — React + TypeScript + Vite + Tailwind CSS)**
   - **Client-Side Envelope Crypto (`src/crypto/`):**
     - `envelope.ts`: `Argon2id` WASM KDF (enforcing `zxcvbn` score >= 3) → wraps/unwraps random 256-bit `DEK` (`AES-256-GCM`); encrypts/decrypts items with unique 96-bit IVs.
     - `shamir.ts`: Clean `GF(256)` Shamir `split(secret, n, m)` and `combine(shares)` using `crypto.getRandomValues` only (tested against known vectors with Vitest), formatted as `PSILY-v1-e{epoch}-idx{i}-{hex}-{typo_checksum}`.
   - **Core Views:**
     - Auth + Vault Setup Wizard (passphrase strength meter via `zxcvbn`, `M-of-N` trustee setup, printable Share Cards).
     - Owner Vault Dashboard (unlocks `DEK` in RAM with passphrase to add/edit letters, shows switch countdown, audit hash-chain status, demo fast-forward controls, and Zero-Knowledge DB Inspector).
     - Check-in Confirmation Page (`/checkin?t=...` → explicit "Confirm I'm Alive" `POST` button).
     - Plain-English Trustee Unlock Portal (`/unlock/:token` → step-by-step share entry with typo detection + client-side decryption).

## Phase 2 Scope (After Phase 1 Passes Tests)
- **New-`DEK` Share Rotation:** Generate fresh `DEK_new`, re-encrypt all items client-side, overwrite server ciphertext, bump `share_epoch`, issue new Share Cards (explicitly documenting rotation protects future updates only).
- **Owner-Held Offline Recovery Kit (`recovery-kit.html`):** Single self-contained HTML file with encrypted snapshot + inline AES-GCM & `GF(256)` Shamir decryptor (held by owner/custodian only, template hash published in repo).
- **Resend Email Integration** (including emailing latest `event_hash` head on each check-in) + **Playwright E2E test** (`create -> split -> trigger -> 2-of-3 decrypt`).
