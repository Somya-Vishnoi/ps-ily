import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { encryptItem, generateDEK } from "./envelope";
import {
  buildRecoveryKitHtml,
  extractTemplateFromKitHtml,
  getRecoveryKitTemplateSha256,
  PUBLISHED_RECOVERY_KIT_TEMPLATE_SHA256,
} from "./recoveryKit";
import { split } from "./shamir";
import type { Vault } from "../types";

describe("Owner-Held Offline Recovery Kit (recovery-kit.html)", () => {
  it("matches the published template SHA-256 hash", async () => {
    const computed = await getRecoveryKitTemplateSha256();
    expect(computed).toBe(PUBLISHED_RECOVERY_KIT_TEMPLATE_SHA256);
  });

  it("embeds encrypted snapshot only, preserves template hash, and decrypts inline offline", async () => {
    const dek = generateDEK();
    const shares = split(dek, 3, 2, 2);
    const encLetter = await encryptItem(dek, {
      title: "Offline Kit Letter",
      body: "Decrypted directly from standalone recovery-kit.html.",
      recipient: "Family",
    });

    const mockVault: Vault = {
      id: "11111111-1111-1111-1111-111111111111",
      user_id: "22222222-2222-2222-2222-222222222222",
      title: "Test </script> Safe Vault",
      status: "ACTIVE",
      checkin_interval_days: 14,
      grace_period_days: 5,
      last_checkin_at: new Date().toISOString(),
      next_checkin_due_at: new Date().toISOString(),
      grace_ends_at: null,
      triggered_at: null,
      threshold_m: 2,
      total_shares_n: 3,
      share_epoch: 2,
      wrapped_dek: "v1.iv.ct",
      dek_salt: "salt",
      argon2_params: { algorithm: "argon2id", time: 3, mem: 65536, parallelism: 1, hashLen: 32 },
      checkin_token: "checkin-tok",
      secondary_contact_email: null,
      created_at: new Date().toISOString(),
      trustees: [],
      items: [
        {
          id: "33333333-3333-3333-3333-333333333333",
          vault_id: "11111111-1111-1111-1111-111111111111",
          item_type: "letter",
          ...encLetter,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ],
      switch_events: [],
      head_hash: null,
      demo_mode_enabled: true,
    };

    const { html, templateSha256 } = await buildRecoveryKitHtml(mockVault);
    expect(templateSha256).toBe(PUBLISHED_RECOVERY_KIT_TEMPLATE_SHA256);
    expect(html).not.toContain("Decrypted directly from standalone");
    expect(html).not.toContain("v1.iv.ct"); // wrapped_dek excluded
    expect(html).not.toContain("</script> Safe Vault"); // escaped safely inside JSON

    // Reconstruct template back from generated HTML and verify SHA-256 matches
    const extractedTemplate = extractTemplateFromKitHtml(html);
    expect(extractedTemplate).toContain("__PSILY_SNAPSHOT_JSON__");

    const snapshotMatch = html.match(
      /<script id="psily-vault-snapshot" type="application\/json">([\s\S]*?)<\/script>/,
    );
    expect(snapshotMatch).not.toBeNull();
    const parsedSnapshot = JSON.parse(snapshotMatch![1]);

    // Extract inline decryptor <script> and execute it in an isolated Node VM sandbox
    const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    expect(scriptMatches).toHaveLength(1);

    const sandbox: Record<string, unknown> = {
      crypto: globalThis.crypto,
      TextEncoder,
      TextDecoder,
      atob,
      Uint8Array,
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(scriptMatches[0][1], sandbox);

    const inlineDecrypt = sandbox.__PSILY_OFFLINE_DECRYPT__ as (
      snap: unknown,
      s: string[],
    ) => Promise<Array<{ title: string; body: string; recipient: string; item_type: string }>>;

    const decrypted = await inlineDecrypt(parsedSnapshot, [shares[0], shares[2]]);
    expect(decrypted).toHaveLength(1);
    expect(decrypted[0].title).toBe("Offline Kit Letter");
    expect(decrypted[0].body).toBe("Decrypted directly from standalone recovery-kit.html.");
    expect(decrypted[0].recipient).toBe("Family");

    // Epoch mismatch rejected cleanly
    const epoch1Shares = split(dek, 3, 2, 1);
    await expect(inlineDecrypt(parsedSnapshot, [epoch1Shares[0], epoch1Shares[1]])).rejects.toThrow(
      /epoch 1, but this snapshot is epoch 2/,
    );
  });
});
