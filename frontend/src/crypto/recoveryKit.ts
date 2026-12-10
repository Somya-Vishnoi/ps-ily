/**
 * Self-contained owner-held Offline Recovery Kit (`recovery-kit.html`) generator & verifier.
 *
 * SECURITY RULE (THREATMODEL.md #4):
 * Never distribute this file to trustees while alive; if M colluding trustees hold both
 * the encrypted snapshot and their M shares, they can bypass server release timing.
 */

import { sha256Hex } from "./encoding";
import type { Vault } from "../types";

export const SNAPSHOT_PLACEHOLDER = "__PSILY_SNAPSHOT_JSON__";

export interface OfflineRecoverySnapshot {
  format_version: "psily-recovery-kit-v1";
  exported_at: string;
  vault_id: string;
  vault_title: string;
  share_epoch: number;
  threshold_m: number;
  total_shares_n: number;
  template_sha256: string;
  items: Array<{
    id: string;
    item_type: "letter" | "instruction";
    encrypted_title: string;
    encrypted_payload: string;
    iv: string;
    content_sha256: string;
  }>;
}

export const RECOVERY_KIT_TEMPLATE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>P.S. ily — Offline Recovery Kit</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #faf8f4;
      color: #1f2421;
      line-height: 1.55;
      padding: 24px 16px 48px;
    }
    .container { max-width: 760px; margin: 0 auto; }
    .card {
      background: #fff;
      border: 1px solid #e6e1d6;
      border-radius: 16px;
      padding: 24px;
      margin-bottom: 18px;
    }
    .warning {
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #7f1d1d;
      border-radius: 12px;
      padding: 14px 16px;
      font-size: 13px;
      margin-bottom: 18px;
    }
    h1, h2 { font-family: Georgia, "Times New Roman", serif; margin: 0 0 8px; }
    h1 { font-size: 30px; }
    h2 { font-size: 22px; }
    .muted { color: #555d58; font-size: 13px; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
    .field { margin-bottom: 14px; }
    label { display: block; font-size: 12px; font-weight: 600; color: #4a524d; margin-bottom: 4px; }
    input[type="text"] {
      width: 100%;
      padding: 10px 12px;
      border: 1px solid #d9d2c5;
      border-radius: 8px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
    }
    .hint { font-size: 12px; margin-top: 4px; }
    .hint.ok { color: #15803d; }
    .hint.err { color: #b91c1c; }
    button {
      background: #2f5d50;
      color: #fff;
      border: 0;
      border-radius: 10px;
      padding: 12px 18px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    button.secondary {
      background: #fff;
      color: #2f5d50;
      border: 1px solid #d9d2c5;
    }
    button:hover { opacity: 0.94; }
    .error-box {
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #991b1b;
      border-radius: 10px;
      padding: 12px;
      font-size: 13px;
      margin-top: 12px;
    }
    .letter {
      border: 1px solid #d9d2c5;
      background: #fff;
      border-radius: 14px;
      padding: 20px;
      margin-bottom: 14px;
    }
    .badge {
      display: inline-block;
      background: #f2efe8;
      color: #2f5d50;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      padding: 2px 8px;
      border-radius: 6px;
      margin-bottom: 6px;
    }
    .body-text {
      white-space: pre-wrap;
      border-top: 1px solid #efeae0;
      padding-top: 12px;
      margin-top: 10px;
      font-size: 14px;
    }
    @media print {
      .no-print { display: none !important; }
      body { background: #fff; padding: 0; }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="warning no-print">
      <strong>OWNER-HELD OFFLINE RECOVERY KIT — DO NOT DISTRIBUTE EARLY.</strong>
      Keep this file with your estate documents or custodian. Giving it to M trustees while alive lets them bypass server check-in gating.
    </div>

    <div class="card">
      <div class="badge">Offline Recovery Kit</div>
      <h1 id="vault-title">P.S. ily Offline Vault</h1>
      <p class="muted" id="vault-meta"></p>
      <p class="muted">Works completely offline with zero network requests. Not a legal will / not legally binding.</p>
    </div>

    <div id="unlock-card" class="card no-print">
      <h2>Enter Trustee Recovery Keys</h2>
      <p class="muted" id="threshold-instructions"></p>
      <form id="unlock-form">
        <div id="share-inputs"></div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px;">
          <button type="submit">Unlock Offline Snapshot</button>
          <button type="button" class="secondary" id="add-slot-btn">Add Key Slot</button>
        </div>
        <div id="unlock-error" class="error-box" style="display:none;"></div>
      </form>
    </div>

    <div id="results-section" style="display:none;">
      <div class="card no-print" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
        <div>
          <strong style="color:#1f4d3f;">Snapshot decrypted locally in browser memory.</strong>
          <div class="muted">Not a legal will / not legally binding.</div>
        </div>
        <button type="button" class="secondary" id="print-btn">Print Letters</button>
      </div>
      <div id="letters-container"></div>
    </div>
  </div>

  <script id="psily-vault-snapshot" type="application/json">__PSILY_SNAPSHOT_JSON__</script>
  <script>
    (function () {
      "use strict";

      function fromBase64(b64) {
        var bin = atob(b64);
        var out = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
      }

      function fromHex(hex) {
        var out = new Uint8Array(hex.length / 2);
        for (var i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
        return out;
      }

      function toHex(bytes) {
        var s = "";
        for (var i = 0; i < bytes.length; i++) s += bytes[i].toString(16).padStart(2, "0");
        return s;
      }

      var CRC_TABLE = (function () {
        var t = new Uint32Array(256);
        for (var i = 0; i < 256; i++) {
          var c = i;
          for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
          t[i] = c >>> 0;
        }
        return t;
      })();

      function crc32Hex(str) {
        var bytes = new TextEncoder().encode(str);
        var crc = 0xffffffff;
        for (var i = 0; i < bytes.length; i++) {
          crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
        }
        return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0");
      }

      function gfAdd(a, b) { return (a ^ b) & 0xff; }

      function gfMul(a, b) {
        var x = a & 0xff, y = b & 0xff, acc = 0;
        for (var bit = 0; bit < 8; bit++) {
          var mask = -(y & 1) & 0xff;
          acc ^= x & mask;
          var carry = x & 0x80;
          x = (x << 1) & 0xff;
          if (carry) x ^= 0x1b;
          y >>>= 1;
        }
        return acc & 0xff;
      }

      function gfPow(base, exp) {
        var r = 1, b = base & 0xff, e = exp;
        while (e > 0) {
          if (e & 1) r = gfMul(r, b);
          b = gfMul(b, b);
          e >>>= 1;
        }
        return r & 0xff;
      }

      function gfInv(a) {
        if ((a & 0xff) === 0) throw new Error("Division by zero in GF(256)");
        return gfPow(a, 254);
      }

      function gfDiv(a, b) { return gfMul(a, gfInv(b)); }

      function parseShare(raw) {
        var norm = String(raw || "").trim();
        var m = /^PSILY-v1-e([1-9]\\d*)-idx([1-9]\\d*)-([0-9a-fA-F]+)-([0-9a-fA-F]{8})$/.exec(norm);
        if (!m) throw new Error("FORMAT");
        var epoch = Number(m[1]);
        var index = Number(m[2]);
        var hex = m[3].toLowerCase();
        var checksum = m[4].toLowerCase();
        if (index < 1 || index > 255 || hex.length === 0 || hex.length % 2 !== 0) throw new Error("FORMAT");
        var expected = crc32Hex("PSILY-v1-e" + epoch + "-idx" + index + "-" + hex);
        if (checksum !== expected) throw new Error("TYPO");
        return { epoch: epoch, index: index, data: fromHex(hex) };
      }

      function combineShares(rawShares) {
        if (rawShares.length < 2) throw new Error("At least 2 recovery keys are required.");
        var parsed = rawShares.map(parseShare);
        var epoch = parsed[0].epoch;
        var len = parsed[0].data.length;
        var seen = {};
        for (var i = 0; i < parsed.length; i++) {
          if (parsed[i].epoch !== epoch) throw new Error("Recovery keys come from different key rotation batches (epochs).");
          if (parsed[i].data.length !== len) throw new Error("Recovery keys have mismatched lengths.");
          if (seen[parsed[i].index]) throw new Error("Duplicate recovery key #" + parsed[i].index + ".");
          seen[parsed[i].index] = true;
        }
        var k = parsed.length;
        var weights = new Uint8Array(k);
        for (var i2 = 0; i2 < k; i2++) {
          var num = 1, den = 1, xi = parsed[i2].index;
          for (var j = 0; j < k; j++) {
            if (i2 === j) continue;
            var xj = parsed[j].index;
            num = gfMul(num, xj);
            den = gfMul(den, gfAdd(xj, xi));
          }
          weights[i2] = gfDiv(num, den);
        }
        var secret = new Uint8Array(len);
        for (var b = 0; b < len; b++) {
          var acc = 0;
          for (var i3 = 0; i3 < k; i3++) acc = gfAdd(acc, gfMul(parsed[i3].data[b], weights[i3]));
          secret[b] = acc;
        }
        return { secret: secret, epoch: epoch };
      }

      async function sha256Hex(str) {
        var c = (typeof window !== "undefined" ? window : globalThis).crypto;
        var digest = await c.subtle.digest("SHA-256", new TextEncoder().encode(str));
        return toHex(new Uint8Array(digest));
      }

      async function aesGcmDecrypt(rawKey, ivBytes, ctBytes) {
        var c = (typeof window !== "undefined" ? window : globalThis).crypto;
        var key = await c.subtle.importKey("raw", rawKey, { name: "AES-GCM" }, false, ["decrypt"]);
        var pt = await c.subtle.decrypt({ name: "AES-GCM", iv: ivBytes }, key, ctBytes);
        return new Uint8Array(pt);
      }

      async function decryptSnapshot(snapshot, rawShares) {
        var c = (typeof window !== "undefined" ? window : globalThis).crypto;
        if (!c || !c.subtle) {
          throw new Error("Web Crypto API is unavailable. Open this file in a modern browser (Chrome, Firefox, or Safari).");
        }
        var combined = combineShares(rawShares);
        if (combined.epoch !== snapshot.share_epoch) {
          combined.secret.fill(0);
          throw new Error("Recovery keys are from epoch " + combined.epoch + ", but this snapshot is epoch " + snapshot.share_epoch + ".");
        }
        try {
          var dec = new TextDecoder();
          var out = [];
          for (var i = 0; i < snapshot.items.length; i++) {
            var item = snapshot.items[i];
            var h = await sha256Hex(item.encrypted_title + "|" + item.iv + "|" + item.encrypted_payload);
            if (h !== item.content_sha256) {
              throw new Error("Encrypted snapshot integrity check failed.");
            }
            var tParts = item.encrypted_title.split(".");
            if (tParts.length !== 3 || tParts[0] !== "v1") throw new Error("Invalid encrypted title format.");
            var titleBytes = await aesGcmDecrypt(combined.secret, fromBase64(tParts[1]), fromBase64(tParts[2]));
            var payloadBytes = await aesGcmDecrypt(combined.secret, fromBase64(item.iv), fromBase64(item.encrypted_payload));
            var parsed = JSON.parse(dec.decode(payloadBytes));
            out.push({
              item_type: item.item_type,
              title: dec.decode(titleBytes),
              recipient: parsed.recipient || "",
              body: parsed.body || ""
            });
          }
          return out;
        } finally {
          combined.secret.fill(0);
        }
      }

      // Expose testable helper hook
      (typeof window !== "undefined" ? window : globalThis).__PSILY_OFFLINE_DECRYPT__ = decryptSnapshot;

      if (typeof document === "undefined") return;
      var rawJson = document.getElementById("psily-vault-snapshot").textContent.trim();
      if (!rawJson || rawJson === "__PSILY_SNAPSHOT_JSON__") return;
      var snapshot = JSON.parse(rawJson);

      document.getElementById("vault-title").textContent = snapshot.vault_title;
      document.getElementById("vault-meta").textContent =
        "Epoch " + snapshot.share_epoch + " · " + snapshot.threshold_m + " of " + snapshot.total_shares_n +
        " keys required · " + snapshot.items.length + " encrypted item(s) · Exported " +
        new Date(snapshot.exported_at).toLocaleString();
      document.getElementById("threshold-instructions").textContent =
        "Enter any " + snapshot.threshold_m + " of the " + snapshot.total_shares_n +
        " trustee recovery keys (PSILY-v1-e" + snapshot.share_epoch + "-...) to decrypt locally.";

      var inputsContainer = document.getElementById("share-inputs");
      function addSlot(idx) {
        var wrap = document.createElement("div");
        wrap.className = "field";
        var lbl = document.createElement("label");
        lbl.textContent = "Trustee Recovery Key #" + idx;
        var inp = document.createElement("input");
        inp.type = "text";
        inp.placeholder = "PSILY-v1-e" + snapshot.share_epoch + "-idx...";
        var hint = document.createElement("div");
        hint.className = "hint";
        inp.addEventListener("input", function () {
          var v = inp.value.trim();
          if (!v) { hint.textContent = ""; hint.className = "hint"; return; }
          try {
            var p = parseShare(v);
            hint.textContent = "Key #" + p.index + " (epoch " + p.epoch + ") looks valid.";
            hint.className = "hint ok";
          } catch (e) {
            hint.textContent = e.message === "TYPO"
              ? "Typo detected in recovery key checksum. Check characters carefully."
              : "Enter a full PSILY-v1-... recovery key.";
            hint.className = "hint err";
          }
        });
        wrap.appendChild(lbl);
        wrap.appendChild(inp);
        wrap.appendChild(hint);
        inputsContainer.appendChild(wrap);
      }

      for (var s = 1; s <= snapshot.threshold_m; s++) addSlot(s);
      document.getElementById("add-slot-btn").addEventListener("click", function () {
        if (inputsContainer.children.length < snapshot.total_shares_n) {
          addSlot(inputsContainer.children.length + 1);
        }
      });

      document.getElementById("print-btn").addEventListener("click", function () { window.print(); });

      document.getElementById("unlock-form").addEventListener("submit", async function (ev) {
        ev.preventDefault();
        var errEl = document.getElementById("unlock-error");
        errEl.style.display = "none";
        var values = [];
        var inputs = inputsContainer.querySelectorAll("input");
        for (var i = 0; i < inputs.length; i++) {
          var val = inputs[i].value.trim();
          if (val) values.push(val);
        }
        if (values.length < snapshot.threshold_m) {
          errEl.textContent = "Please enter at least " + snapshot.threshold_m + " recovery keys.";
          errEl.style.display = "block";
          return;
        }
        try {
          var items = await decryptSnapshot(snapshot, values);
          var container = document.getElementById("letters-container");
          container.textContent = "";
          if (items.length === 0) {
            var empty = document.createElement("div");
            empty.className = "card muted";
            empty.textContent = "Snapshot unlocked cleanly, and it contains zero letters or instructions.";
            container.appendChild(empty);
          } else {
            for (var j = 0; j < items.length; j++) {
              var card = document.createElement("article");
              card.className = "letter";
              var badge = document.createElement("div");
              badge.className = "badge";
              badge.textContent = items[j].item_type;
              var h2 = document.createElement("h2");
              h2.textContent = items[j].title;
              card.appendChild(badge);
              card.appendChild(h2);
              if (items[j].recipient) {
                var rec = document.createElement("div");
                rec.className = "muted";
                rec.textContent = "For: " + items[j].recipient;
                card.appendChild(rec);
              }
              var body = document.createElement("div");
              body.className = "body-text";
              body.textContent = items[j].body;
              card.appendChild(body);
              container.appendChild(card);
            }
          }
          document.getElementById("results-section").style.display = "block";
        } catch (err) {
          errEl.textContent = err && err.message ? err.message : "Could not unlock snapshot with those keys.";
          errEl.style.display = "block";
        }
      });

    })();
  </script>
</body>
</html>
`;

// Published SHA-256 of RECOVERY_KIT_TEMPLATE (verified by automated tests & repo docs).
export const PUBLISHED_RECOVERY_KIT_TEMPLATE_SHA256 =
  "cad79dcfd510ac685d0001c5f0b1b6d8d3e2fe3b91934038dc93f33a1eb722de";

export async function getRecoveryKitTemplateSha256(): Promise<string> {
  return sha256Hex(RECOVERY_KIT_TEMPLATE);
}

export function extractTemplateFromKitHtml(kitHtml: string): string {
  return kitHtml.replace(
    /(<script id="psily-vault-snapshot" type="application\/json">)[\s\S]*?(<\/script>)/,
    `$1${SNAPSHOT_PLACEHOLDER}$2`,
  );
}

function escapeJsonForScriptTag(json: string): string {
  return json
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

export async function buildRecoveryKitHtml(vault: Vault): Promise<{
  html: string;
  templateSha256: string;
}> {
  const templateSha256 = await getRecoveryKitTemplateSha256();
  const snapshot: OfflineRecoverySnapshot = {
    format_version: "psily-recovery-kit-v1",
    exported_at: new Date().toISOString(),
    vault_id: vault.id,
    vault_title: vault.title,
    share_epoch: vault.share_epoch,
    threshold_m: vault.threshold_m,
    total_shares_n: vault.total_shares_n,
    template_sha256: templateSha256,
    items: vault.items.map((item) => ({
      id: item.id,
      item_type: item.item_type,
      encrypted_title: item.encrypted_title,
      encrypted_payload: item.encrypted_payload,
      iv: item.iv,
      content_sha256: item.content_sha256,
    })),
  };

  const safeJson = escapeJsonForScriptTag(JSON.stringify(snapshot));
  const html = RECOVERY_KIT_TEMPLATE.replace(SNAPSHOT_PLACEHOLDER, safeJson);
  return { html, templateSha256 };
}
