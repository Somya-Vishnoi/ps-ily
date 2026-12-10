# P.S. ily

**Zero-knowledge digital legacy vault & dead-man's switch** powered by client-side `AES-256-GCM` encryption, `M-of-N` Shamir's Secret Sharing over `GF(256)`, and a hash-chained check-in state machine.

> **Honest security claim:** The server stores zero keys and zero plaintext; trust shifts to the client code it serves (see [THREATMODEL.md](./THREATMODEL.md)). P.S. ily is a technical tool, not a legally binding will.

## Architecture
- **Envelope Encryption (`KEK` + `DEK`):** Vault items are encrypted client-side with a random 256-bit `DEK` (`AES-256-GCM`, unique IV per item). For owner editing, `DEK` is wrapped using an `Argon2id`-derived key from a strong passphrase (`zxcvbn` score >= 3).
- **Threshold Recovery (`M-of-N` Shamir over `GF(256)`):** The same `DEK` is split into `N` trustee shares (`crypto.getRandomValues`) with embedded typo-detection checksums.
- **Dead-Man's Switch State Machine:** `ACTIVE -> GRACE -> TRIGGERED -> UNLOCKED`. Check-ins use a safe `GET` landing page + explicit `POST` confirmation so email link scanners cannot accidentally reset timers.
- **Externally Anchored Audit Log:** `switch_events` are SHA-256 hash-chained (`prev_hash -> event_hash`), with the head hash emailed to the owner on each check-in.
- **Owner-Held Offline Recovery Kit:** Exportable single-file `recovery-kit.html` (kept by the owner/custodian, never sent early to trustees) so the vault remains decryptable offline decades later. Published template SHA-256: `cad79dcfd510ac685d0001c5f0b1b6d8d3e2fe3b91934038dc93f33a1eb722de` (see [recovery-kit.template.sha256](./recovery-kit.template.sha256)).

## Planned Layout
- `backend/` — FastAPI, SQLAlchemy, Alembic, Postgres, Pytest
- `frontend/` — React, TypeScript, Vite, Tailwind CSS, Web Crypto API, Playwright
- `THREATMODEL.md` — Full threat model, caveats, and ranked residual risks
