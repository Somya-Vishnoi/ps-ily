/**
 * Clean GF(256) Shamir's Secret Sharing implementation using Web Crypto CSPRNG only.
 *
 * Field: GF(2^8) defined by the AES/Rijndael irreducible polynomial x^8 + x^4 + x^3 + x + 1 (0x11b).
 * Share format: PSILY-v1-e{epoch}-idx{i}-{hex}-{typo_checksum}
 * Note: The embedded CRC-32 checksum detects accidental transcription typos only, not adversarial forgery.
 */

import { crc32Hex, fromHex, getWebCrypto, toHex } from "./encoding";

export type ShareErrorCode =
  | "INVALID_FORMAT"
  | "TYPO_CHECKSUM"
  | "INVALID_INDEX"
  | "INSUFFICIENT_SHARES"
  | "DUPLICATE_INDEX"
  | "EPOCH_MISMATCH"
  | "LENGTH_MISMATCH";

export class ShareError extends Error {
  readonly code: ShareErrorCode;

  constructor(code: ShareErrorCode, message: string) {
    super(message);
    this.name = "ShareError";
    this.code = code;
  }
}

export interface ParsedShare {
  raw: string;
  epoch: number;
  index: number;
  data: Uint8Array;
  checksum: string;
}

export function gfAdd(a: number, b: number): number {
  return (a ^ b) & 0xff;
}

/**
 * Multiply two GF(2^8) elements modulo x^8 + x^4 + x^3 + x + 1 (0x11b).
 * Always executes 8 iterations without secret-dependent lookup tables.
 */
export function gfMul(a: number, b: number): number {
  let x = a & 0xff;
  let y = b & 0xff;
  let acc = 0;

  for (let bit = 0; bit < 8; bit++) {
    const mask = -(y & 1) & 0xff;
    acc ^= x & mask;
    const carry = x & 0x80;
    x = (x << 1) & 0xff;
    if (carry) {
      x ^= 0x1b;
    }
    y >>>= 1;
  }
  return acc & 0xff;
}

export function gfPow(base: number, exp: number): number {
  let result = 1;
  let b = base & 0xff;
  let e = exp;
  while (e > 0) {
    if (e & 1) {
      result = gfMul(result, b);
    }
    b = gfMul(b, b);
    e >>>= 1;
  }
  return result & 0xff;
}

export function gfInv(a: number): number {
  const val = a & 0xff;
  if (val === 0) {
    throw new Error("Cannot invert zero in GF(256)");
  }
  // Multiplicative group of GF(2^8) has order 255, so a^254 = a^(-1).
  return gfPow(val, 254);
}

export function gfDiv(a: number, b: number): number {
  return gfMul(a, gfInv(b));
}

function evalPolynomial(coeffs: Uint8Array, x: number): number {
  let acc = 0;
  for (let i = coeffs.length - 1; i >= 0; i--) {
    acc = gfAdd(gfMul(acc, x), coeffs[i]);
  }
  return acc;
}

export function formatShare(epoch: number, index: number, data: Uint8Array): string {
  const hex = toHex(data);
  const body = `PSILY-v1-e${epoch}-idx${index}-${hex}`;
  const checksum = crc32Hex(body);
  return `${body}-${checksum}`;
}

export function parseShare(rawInput: string): ParsedShare {
  const normalized = rawInput.trim();
  const match = /^PSILY-v1-e([1-9]\d*)-idx([1-9]\d*)-([0-9a-fA-F]+)-([0-9a-fA-F]{8})$/.exec(
    normalized,
  );
  if (!match) {
    throw new ShareError(
      "INVALID_FORMAT",
      "Share does not match expected PSILY-v1 format.",
    );
  }

  const epoch = Number(match[1]);
  const index = Number(match[2]);
  const hex = match[3].toLowerCase();
  const checksum = match[4].toLowerCase();

  if (!Number.isSafeInteger(index) || index < 1 || index > 255) {
    throw new ShareError("INVALID_INDEX", "Share index must be between 1 and 255.");
  }

  if (hex.length === 0 || hex.length % 2 !== 0) {
    throw new ShareError("INVALID_FORMAT", "Share payload must contain whole bytes.");
  }

  const expectedChecksum = crc32Hex(`PSILY-v1-e${epoch}-idx${index}-${hex}`);
  if (checksum !== expectedChecksum) {
    throw new ShareError(
      "TYPO_CHECKSUM",
      "Checksum mismatch — there appears to be a typo in this recovery key.",
    );
  }

  return {
    raw: `PSILY-v1-e${epoch}-idx${index}-${hex}-${checksum}`,
    epoch,
    index,
    data: fromHex(hex),
    checksum,
  };
}

/**
 * Split a secret byte array into `n` shares with threshold `m` over GF(256).
 * Uses `crypto.getRandomValues` exclusively for random polynomial coefficients.
 */
export function split(
  secret: Uint8Array,
  n: number,
  m: number,
  epoch = 1,
): string[] {
  if (secret.length === 0) {
    throw new Error("Secret must not be empty");
  }
  if (!Number.isInteger(n) || !Number.isInteger(m) || m < 2 || m > n || n > 255) {
    throw new Error("Invalid threshold parameters: require 2 <= m <= n <= 255");
  }
  if (!Number.isInteger(epoch) || epoch < 1) {
    throw new Error("Share epoch must be a positive integer");
  }

  const webCrypto = getWebCrypto();
  const sharesBytes: Uint8Array[] = Array.from(
    { length: n },
    () => new Uint8Array(secret.length),
  );
  const coeffs = new Uint8Array(m);

  try {
    for (let byteIdx = 0; byteIdx < secret.length; byteIdx++) {
      coeffs[0] = secret[byteIdx];
      const randomCoeffs = coeffs.subarray(1);
      webCrypto.getRandomValues(randomCoeffs);

      for (let shareIdx = 0; shareIdx < n; shareIdx++) {
        sharesBytes[shareIdx][byteIdx] = evalPolynomial(coeffs, shareIdx + 1);
      }
    }
  } finally {
    coeffs.fill(0);
  }

  return sharesBytes.map((data, idx) => formatShare(epoch, idx + 1, data));
}

/**
 * Reconstruct a secret from `M` or more valid formatted shares using Lagrange interpolation at x = 0.
 */
export function combine(rawShares: string[]): Uint8Array {
  if (rawShares.length < 2) {
    throw new ShareError("INSUFFICIENT_SHARES", "At least 2 recovery keys are required.");
  }

  const parsed = rawShares.map(parseShare);
  const epoch = parsed[0].epoch;
  const length = parsed[0].data.length;
  const seenIndices = new Set<number>();

  for (const share of parsed) {
    if (share.epoch !== epoch) {
      throw new ShareError(
        "EPOCH_MISMATCH",
        "Recovery keys belong to different key rotation epochs.",
      );
    }
    if (share.data.length !== length) {
      throw new ShareError(
        "LENGTH_MISMATCH",
        "Recovery keys have mismatched lengths and cannot belong to the same vault.",
      );
    }
    if (seenIndices.has(share.index)) {
      throw new ShareError(
        "DUPLICATE_INDEX",
        `Duplicate recovery key #${share.index}. Each trustee must provide their own distinct key.`,
      );
    }
    seenIndices.add(share.index);
  }

  const k = parsed.length;
  // Precompute Lagrange basis weights at x = 0: L_i(0) = prod_{j != i} (x_j / (x_j ^ x_i))
  const weights = new Uint8Array(k);
  for (let i = 0; i < k; i++) {
    let num = 1;
    let den = 1;
    const xi = parsed[i].index;
    for (let j = 0; j < k; j++) {
      if (i === j) continue;
      const xj = parsed[j].index;
      num = gfMul(num, xj);
      den = gfMul(den, gfAdd(xj, xi));
    }
    weights[i] = gfDiv(num, den);
  }

  const secret = new Uint8Array(length);
  for (let byteIdx = 0; byteIdx < length; byteIdx++) {
    let acc = 0;
    for (let i = 0; i < k; i++) {
      acc = gfAdd(acc, gfMul(parsed[i].data[byteIdx], weights[i]));
    }
    secret[byteIdx] = acc;
  }

  return secret;
}
