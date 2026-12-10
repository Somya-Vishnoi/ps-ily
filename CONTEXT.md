# Conversation Context & Decision Log (Handoff Notes)

This file is for AI assistant continuity across chats (not part of the public product pitch).

## Who the User Is & Preferences
- **Background:** 4th-year B.Tech student building a flagship resume project ("Whiplash short film -> feature film" ambition: tight, real, impressive v1 you wouldn't be embarrassed to show friends, with real-world scale).
- **Communication preference:** User may write in English or Devanagari-transliterated English; **always reply in English only (English script)**.
- **Previous project (`Leitmotif`):** Deleted completely (local files, local Postgres DBs, Vercel project, Neon DB; user handles final GitHub `delete_repo` click/command). Do not revisit Leitmotif.

## Why We Rejected Other Ideas (And Picked **P.S. ily**)
1. **No "ChatGPT prompt away" wrappers:** If a user can paste something into ChatGPT and get 90% of the value, skip it.
2. **No dry B2B/devtools ("engineers-for-engineers"):** User wanted a real-world consumer problem, not another webhook proxy, CI runner, or log viewer.
3. **No social/chatroom/review clones:** Letterboxd, Substack, Fable already exist; users go off-topic in chatrooms.
4. **No music/audio DSP, no sports, no finance, no "artist's project":** Outside user's target/interest or weak signal for hiring SWE roles.
5. **No cold-start network-effect traps:** Rejected *DeadZone* (mesh messenger) because pure BLE/Wi-Fi Direct mesh fails across 1 km without high crowd density.
6. **Why P.S. ily (Zero-Knowledge Digital Legacy + Dead-Man's Switch) won:**
   - Named after *P.S. I Love You* (`P.S. ily`).
   - Zero cold-start problem: works immediately for 1 user + 2–3 trustees (who don't need an app beforehand).
   - Real applied cryptography + state machine + adversarial threat model that shines in SWE interviews.

## Key Security & Design Conclusions (Must Respect)
1. **Honest ZK claim:** Never say *"the server owner can't read anything."* Say: **"The server stores zero keys and zero plaintext; trust shifts to the open-source client code it serves."**
2. **Key handling (`[YOU DECIDE]` resolved):** Two-layer **KEK + DEK** envelope. Random 256-bit `DEK` encrypts items (`AES-256-GCM`). Owner's strong passphrase (`zxcvbn` score >= 3 + `Argon2id` WASM) wraps `DEK` (`wrapped_dek`) so owner can edit later without re-issuing shares. Same `DEK` is split via `M-of-N` Shamir for trustees. Document honestly in `THREATMODEL.md` that weak passphrases would be brute-forceable offline if `wrapped_dek` leaks.
3. **Rotation = New `DEK` only:** Never just bump an epoch counter on the same `DEK`. Rotation must generate a fresh `DEK`, re-encrypt all items client-side, overwrite server ciphertext, and state openly that rotation protects future updates only (old snapshots + old shares still open old data).
4. **Offline recovery kit (`recovery-kit.html`) is owner-held only:** Never distribute it early to trustees (otherwise `M` colluding trustees bypass server gating). Publish kit template hash in repo.
5. **Shamir implementation:** Do NOT use `secrets.js-grempe`. Write a clean `GF(256)` implementation using `crypto.getRandomValues` only, **tested against known vectors** (never claim "audited"). Format includes typo-detection checksum (explicitly labeled typo detection, not adversarial integrity).
6. **Bot-scanner-safe check-ins:** `GET /checkin` must be read-only; timer resets only on explicit user `POST /api/checkin/confirm`.
7. **Hash-chained audit log:** `switch_events` uses `prev_hash -> event_hash` (SHA-256) and emails the latest head hash to the owner on each check-in as an external anchor.
8. **Scope discipline:** Cut Cloudflare R2 / file uploads and rich-text WYSIWYG for Phase 1. Keep Phase 1 tight (encrypted text/JSON letters & instructions, Argon2id + Shamir, switch state machine, unlock portal, `THREATMODEL.md`, Pytest) and Phase 2 (rotation, offline `recovery-kit.html`, Resend + head-hash email anchoring, Playwright E2E).
