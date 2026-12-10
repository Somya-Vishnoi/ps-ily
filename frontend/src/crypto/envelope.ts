/**
 * Client-side Envelope Cryptography:
 * - zxcvbn passphrase strength enforcement (score >= 3)
 * - Argon2id WASM key derivation (KEK)
 * - AES-256-GCM DEK wrapping/unwrapping and per-item encryption with unique 96-bit IVs
 */

import { argon2id } from "hash-wasm";

import { fromBase64, getWebCrypto, sha256Hex, toBase64 } from "./encoding";

export interface Argon2Params {
  algorithm: "argon2id";
  time: number;
  mem: number;
  parallelism: number;
  hashLen: number;
}

export const DEFAULT_ARGON2_PARAMS: Argon2Params = {
  algorithm: "argon2id",
  time: 3,
  mem: 65536, // 64 MiB
  parallelism: 1,
  hashLen: 32,
};

export interface VaultItemPlaintext {
  title: string;
  body: string;
  recipient?: string;
}

export interface EncryptedVaultItemFields {
  encrypted_title: string;
  encrypted_payload: string;
  iv: string;
  content_sha256: string;
}

export function generateDEK(): Uint8Array {
  const dek = new Uint8Array(32);
  getWebCrypto().getRandomValues(dek);
  return dek;
}

async function deriveKEK(
  passphrase: string,
  salt: Uint8Array,
  params: Argon2Params,
): Promise<Uint8Array> {
  if (params.algorithm !== "argon2id") {
    throw new Error(`Unsupported KDF algorithm: ${params.algorithm}`);
  }
  return argon2id({
    password: passphrase,
    salt,
    parallelism: params.parallelism,
    iterations: params.time,
    memorySize: params.mem,
    hashLength: params.hashLen,
    outputType: "binary",
  });
}

async function aesGcmEncrypt(
  rawKey: Uint8Array,
  plaintext: Uint8Array,
): Promise<{ iv: Uint8Array; ciphertext: Uint8Array }> {
  const webCrypto = getWebCrypto();
  const iv = new Uint8Array(12);
  webCrypto.getRandomValues(iv);

  const keyBuf = new Uint8Array(rawKey).buffer;
  const cryptoKey = await webCrypto.subtle.importKey(
    "raw",
    keyBuf,
    { name: "AES-GCM" },
    false,
    ["encrypt"],
  );

  const ctBuffer = await webCrypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    cryptoKey,
    new Uint8Array(plaintext).buffer,
  );
  return { iv, ciphertext: new Uint8Array(ctBuffer) };
}

async function aesGcmDecrypt(
  rawKey: Uint8Array,
  iv: Uint8Array,
  ciphertext: Uint8Array,
): Promise<Uint8Array> {
  const webCrypto = getWebCrypto();
  const keyBuf = new Uint8Array(rawKey).buffer;
  const cryptoKey = await webCrypto.subtle.importKey(
    "raw",
    keyBuf,
    { name: "AES-GCM" },
    false,
    ["decrypt"],
  );

  const ptBuffer = await webCrypto.subtle.decrypt(
    { name: "AES-GCM", iv: new Uint8Array(iv) },
    cryptoKey,
    new Uint8Array(ciphertext).buffer,
  );
  return new Uint8Array(ptBuffer);
}

export async function wrapDEK(
  dek: Uint8Array,
  passphrase: string,
  params: Argon2Params = DEFAULT_ARGON2_PARAMS,
): Promise<{ wrappedDek: string; dekSalt: string; argon2Params: Argon2Params }> {
  if (dek.length !== 32) {
    throw new Error("DEK must be 256 bits (32 bytes)");
  }
  const { evaluatePassphrase } = await import("./passphrase");
  const strength = evaluatePassphrase(passphrase);
  if (!strength.meetsMinimum) {
    throw new Error("Passphrase is too weak. Choose a passphrase with strength score >= 3.");
  }

  const salt = new Uint8Array(16);
  getWebCrypto().getRandomValues(salt);

  const kek = await deriveKEK(passphrase, salt, params);
  try {
    const { iv, ciphertext } = await aesGcmEncrypt(kek, dek);
    return {
      wrappedDek: `v1.${toBase64(iv)}.${toBase64(ciphertext)}`,
      dekSalt: toBase64(salt),
      argon2Params: params,
    };
  } finally {
    kek.fill(0);
  }
}

export async function unwrapDEK(
  wrappedDek: string,
  dekSaltB64: string,
  params: Argon2Params,
  passphrase: string,
): Promise<Uint8Array> {
  const parts = wrappedDek.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") {
    throw new Error("Invalid wrapped DEK format");
  }
  const iv = fromBase64(parts[1]);
  const ciphertext = fromBase64(parts[2]);
  const salt = fromBase64(dekSaltB64);

  const kek = await deriveKEK(passphrase, salt, params);
  try {
    const dek = await aesGcmDecrypt(kek, iv, ciphertext);
    if (dek.length !== 32) {
      throw new Error("Unwrapped DEK has unexpected byte length");
    }
    return dek;
  } catch {
    throw new Error("Incorrect vault passphrase or corrupted key envelope");
  } finally {
    kek.fill(0);
  }
}

export async function encryptItem(
  dek: Uint8Array,
  plaintext: VaultItemPlaintext,
): Promise<EncryptedVaultItemFields> {
  if (dek.length !== 32) {
    throw new Error("DEK must be 256 bits (32 bytes)");
  }
  const encoder = new TextEncoder();

  // Encrypt title and payload with separate, freshly generated 96-bit IVs (never reuse an IV).
  const titleEnc = await aesGcmEncrypt(dek, encoder.encode(plaintext.title));
  const encrypted_title = `v1.${toBase64(titleEnc.iv)}.${toBase64(titleEnc.ciphertext)}`;

  const payloadJson = JSON.stringify({
    body: plaintext.body,
    recipient: plaintext.recipient ?? "",
  });
  const payloadEnc = await aesGcmEncrypt(dek, encoder.encode(payloadJson));
  const iv = toBase64(payloadEnc.iv);
  const encrypted_payload = toBase64(payloadEnc.ciphertext);

  // Hash ciphertext fields (never plaintext) so integrity verification leaks zero plaintext hints.
  const content_sha256 = await sha256Hex(`${encrypted_title}|${iv}|${encrypted_payload}`);

  return {
    encrypted_title,
    encrypted_payload,
    iv,
    content_sha256,
  };
}

export async function decryptItem(
  dek: Uint8Array,
  encrypted: EncryptedVaultItemFields,
): Promise<VaultItemPlaintext> {
  if (dek.length !== 32) {
    throw new Error("DEK must be 256 bits (32 bytes)");
  }

  const expectedHash = await sha256Hex(
    `${encrypted.encrypted_title}|${encrypted.iv}|${encrypted.encrypted_payload}`,
  );
  if (expectedHash !== encrypted.content_sha256) {
    throw new Error("Encrypted item integrity check failed (ciphertext altered on server)");
  }

  const titleParts = encrypted.encrypted_title.split(".");
  if (titleParts.length !== 3 || titleParts[0] !== "v1") {
    throw new Error("Invalid encrypted title format");
  }

  const decoder = new TextDecoder();
  const titleBytes = await aesGcmDecrypt(
    dek,
    fromBase64(titleParts[1]),
    fromBase64(titleParts[2]),
  );
  const payloadBytes = await aesGcmDecrypt(
    dek,
    fromBase64(encrypted.iv),
    fromBase64(encrypted.encrypted_payload),
  );

  const parsedPayload = JSON.parse(decoder.decode(payloadBytes)) as {
    body?: string;
    recipient?: string;
  };

  return {
    title: decoder.decode(titleBytes),
    body: parsedPayload.body ?? "",
    recipient: parsedPayload.recipient || undefined,
  };
}

export async function reencryptItemsForRotation<
  T extends EncryptedVaultItemFields & { id: string; item_type: "letter" | "instruction" },
>(
  oldDek: Uint8Array,
  newDek: Uint8Array,
  items: T[],
): Promise<
  Array<
    EncryptedVaultItemFields & {
      id: string;
      item_type: "letter" | "instruction";
    }
  >
> {
  return Promise.all(
    items.map(async (item) => {
      const plaintext = await decryptItem(oldDek, item);
      const reencrypted = await encryptItem(newDek, plaintext);
      return {
        id: item.id,
        item_type: item.item_type,
        ...reencrypted,
      };
    }),
  );
}
