import { describe, expect, it } from "vitest";
import {
  decryptItem,
  encryptItem,
  generateDEK,
  reencryptItemsForRotation,
  unwrapDEK,
  wrapDEK,
} from "./envelope";
import { evaluatePassphrase } from "./passphrase";
import { combine, split } from "./shamir";

describe("Envelope cryptography (zxcvbn + Argon2id + AES-256-GCM)", () => {
  it("enforces zxcvbn passphrase score >= 3", () => {
    const weak = evaluatePassphrase("password123");
    expect(weak.score).toBeLessThan(3);
    expect(weak.meetsMinimum).toBe(false);

    const strong = evaluatePassphrase("correct-horse-violet-harbor-92!");
    expect(strong.score).toBeGreaterThanOrEqual(3);
    expect(strong.meetsMinimum).toBe(true);
  });

  it("wraps and unwraps a 256-bit DEK via Argon2id and rejects wrong passphrases", async () => {
    const dek = generateDEK();
    const passphrase = "velvet-lantern-river-compass-48";

    // Use modest memorySize in unit test so CI stays snappy while exercising real Argon2id WASM
    const testParams = {
      algorithm: "argon2id" as const,
      time: 2,
      mem: 16384,
      parallelism: 1,
      hashLen: 32,
    };

    await expect(wrapDEK(dek, "weakpass", testParams)).rejects.toThrow(/too weak/);

    const wrapped = await wrapDEK(dek, passphrase, testParams);
    expect(wrapped.wrappedDek.startsWith("v1.")).toBe(true);

    const recovered = await unwrapDEK(
      wrapped.wrappedDek,
      wrapped.dekSalt,
      wrapped.argon2Params,
      passphrase,
    );
    expect(recovered).toEqual(dek);

    await expect(
      unwrapDEK(wrapped.wrappedDek, wrapped.dekSalt, wrapped.argon2Params, "wrong-passphrase-123"),
    ).rejects.toThrow(/Incorrect vault passphrase/);
  });

  it("encrypts items with unique 96-bit IVs and decrypts via Shamir-reconstructed DEK", async () => {
    const dek = generateDEK();
    const shares = split(dek, 3, 2, 1);

    const enc1 = await encryptItem(dek, {
      title: "Letter to my sister",
      body: "Look in the oak drawer for the film negatives.",
      recipient: "Maya",
    });
    const enc2 = await encryptItem(dek, {
      title: "Letter to my sister",
      body: "Look in the oak drawer for the film negatives.",
      recipient: "Maya",
    });

    // Unique IVs ensure identical plaintext produces distinct ciphertext every time
    expect(enc1.iv).not.toBe(enc2.iv);
    expect(enc1.encrypted_payload).not.toBe(enc2.encrypted_payload);
    expect(enc1.encrypted_title).not.toBe(enc2.encrypted_title);

    // Reconstruct DEK from trustee shares 1 and 3 and decrypt
    const trusteeDek = combine([shares[0], shares[2]]);
    const dec = await decryptItem(trusteeDek, enc1);
    expect(dec.title).toBe("Letter to my sister");
    expect(dec.body).toBe("Look in the oak drawer for the film negatives.");
    expect(dec.recipient).toBe("Maya");

    // Tampering with ciphertext is detected by content_sha256 before/during decryption
    const tampered = { ...enc1, encrypted_payload: enc2.encrypted_payload };
    await expect(decryptItem(trusteeDek, tampered)).rejects.toThrow(/integrity check failed/);
  });

  it("re-encrypts all items under a fresh DEK during key rotation so old DEK cannot read updated ciphertext", async () => {
    const oldDek = generateDEK();
    const newDek = generateDEK();

    const encOld = await encryptItem(oldDek, {
      title: "Original Secret",
      body: "Updated message body.",
      recipient: "Carol",
    });

    const rotated = await reencryptItemsForRotation(oldDek, newDek, [
      { id: "item-1", item_type: "letter", ...encOld },
    ]);

    expect(rotated[0].iv).not.toBe(encOld.iv);
    expect(rotated[0].encrypted_payload).not.toBe(encOld.encrypted_payload);

    // Old DEK cannot decrypt rotated ciphertext
    await expect(decryptItem(oldDek, rotated[0])).rejects.toThrow();

    // New DEK decrypts cleanly
    const decNew = await decryptItem(newDek, rotated[0]);
    expect(decNew.title).toBe("Original Secret");
    expect(decNew.body).toBe("Updated message body.");
  });
});
