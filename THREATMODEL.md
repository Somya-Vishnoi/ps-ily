# P.S. ily — Threat Model

## Assets
- **Vault plaintext**: final letters, credentials, and instructions
- **Data Encryption Key (`DEK`)**: random 256-bit key encrypting all vault items (`AES-256-GCM`)
- **Wrapped `DEK` (`wrapped_dek`)**: `DEK` encrypted client-side with an Argon2id key derived from the owner's vault passphrase
- **Shamir shares**: `M-of-N` threshold shares of `DEK` (one per trustee)
- **Check-in state**: server-tracked timer (`ACTIVE -> GRACE -> TRIGGERED -> UNLOCKED`) that gates ciphertext release

## Trust Assumptions
- Owner's and trustees' browsers and devices are not compromised
- Browser Web Crypto API (`crypto.subtle`, `crypto.getRandomValues`) is correct
- Shamir math over `GF(256)` holds: fewer than `M` shares reveal zero bits of `DEK`
- **Key handling decision**: `DEK` is wrapped with an owner passphrase (`Argon2id` + `zxcvbn` strength enforcement, minimum score >= 3) and stored as `wrapped_dek` ciphertext on the server so the owner can log in and edit later without re-issuing trustee shares on every edit. `DEK` exists in browser memory only during an active session.

## Attackers

| # | Attacker | Can | Cannot | Mitigation |
|---|----------|-----|--------|------------|
| 1 | **DB / storage breach** (Postgres leak) | Read ciphertext items, `wrapped_dek`, emails, check-in timestamps | Decrypt vault items **assuming a strong owner passphrase** | `AES-256-GCM` with unique 96-bit IV per item; Argon2id key derivation + `zxcvbn` score >= 3. *Weak passphrases remain vulnerable to offline brute-force against `wrapped_dek`.* |
| 2 | **Malicious or compromised server/host** (hacked deploy, supply chain) | Ship modified JS that steals `DEK`, passphrase, or plaintext during create/edit/unlock | Nothing is stopped by browser code alone. **Zero-knowledge claim fails here** | Open source, pinned dependencies, offline `recovery-kit.html` with published template SHA-256 (`cad79dcfd510ac685d0001c5f0b1b6d8d3e2fe3b91934038dc93f33a1eb722de` in `recovery-kit.template.sha256`). **Residual risk, stated openly.** |
| 3 | **Single trustee** (< M shares) | Lose, leak, or hand over their share | Decrypt alone | `M >= 2`, `DEK` rotation (`new DEK` + re-encrypt) limits future exposure |
| 4 | **M colluding trustees** | Decrypt early *if* they already possess the ciphertext | Download server ciphertext before `TRIGGERED` | Server-side gate on `GET /api/unlock/:token`; **owner-held** offline recovery kit must never be distributed to trustees early. *This makes the server a trust point for release timing — accepted tradeoff.* |
| 5 | **Owner's email attacker** | Check in forever (suppress switch), read check-in links | Read vault | Confirm via explicit `POST` (not `GET`), rotating single-use tokens, secondary escalation contact |
| 6 | **Trustee's email attacker** | Steal unlock link | Decrypt without `M` shares | Link alone is useless; shares live on trustee cards/devices, not in email |
| 7 | **Email link scanner / bot** | Pre-fetch `GET` check-in URLs | Reset the timer | `GET /checkin` renders a confirmation page with zero DB mutation; timer resets only on explicit `POST` |
| 8 | **DB write attacker / insider** | Force `TRIGGERED`, rewrite unanchored rows | Decrypt vault | Hash-chained `switch_events` (`prev_hash -> event_hash`), head hash emailed to owner on every check-in as an external anchor |
| 9 | **Network attacker** | Observe traffic metadata | Read content | TLS, HSTS |
| 10 | **Corrupt or mistyped share** | Cause `combine()` to output garbage | N/A | Embedded typo-detection checksum (`PSILY-v1-...`) + `AES-GCM` authentication tag failure detection |

## Explicit Caveats & Non-Claims
- **Server-served JS:** *"The server stores zero keys and zero plaintext; trust shifts to the client code it serves."*
- **Rotation is not retroactive revocation:** Rotating to a new `DEK` protects future vault updates and un-downloaded server ciphertext. Any trustee who already possesses an older ciphertext snapshot + old `M` shares can still decrypt that old snapshot.
- **Typo detection ≠ adversarial integrity:** Share checksums detect accidental transcription/QR-scan errors only.
- **Not a legal will:** P.S. ily is a technical tool, not a legally binding will or probate instrument.

## Out of Scope
- Compromised owner or trustee device / malware
- Rubber-hose coercion of owner or trustees
- Metadata privacy (server knows owner email, trustee emails, and check-in timestamps)
- Proof of death (silence is a heuristic, not legal proof of death)
- Multi-decade hosted service survival (mitigated via open-source self-hosting and owner-held offline recovery kit)

## Residual Risks (Ranked)
1. **Hostile server code delivery (#2)** — biggest architectural hole in any browser-based ZK app.
2. **Trustee attrition** — losing shares below `M` permanently locks the vault unless rotated while alive.
3. **False trigger on a living owner** — mitigated via grace window + secondary escalation contact.
4. **Hosting longevity** — mitigated via self-hosting + owner-held offline `recovery-kit.html`.
