import { describe, expect, it } from "vitest";
import {
  combine,
  formatShare,
  gfAdd,
  gfDiv,
  gfInv,
  gfMul,
  parseShare,
  ShareError,
  split,
} from "./shamir";

describe("GF(256) field arithmetic", () => {
  it("matches FIPS 197 AES GF(2^8) multiplication test vectors", () => {
    expect(gfMul(0x57, 0x83)).toBe(0xc1);
    expect(gfMul(0x57, 0x13)).toBe(0xfe);
    expect(gfMul(0xae, 0x02)).toBe(0x47);
    expect(gfMul(0x00, 0x9b)).toBe(0x00);
    expect(gfMul(0x01, 0x9b)).toBe(0x9b);
  });

  it("satisfies additive and multiplicative inverse axioms across all nonzero elements", () => {
    for (let a = 1; a <= 255; a++) {
      expect(gfAdd(a, a)).toBe(0);
      const inv = gfInv(a);
      expect(gfMul(a, inv)).toBe(1);
      expect(gfDiv(a, a)).toBe(1);
    }
    expect(() => gfInv(0)).toThrow();
  });
});

describe("Shamir secret sharing over GF(256)", () => {
  it("reconstructs known 2-of-3 linear polynomial vector across every subset", () => {
    // Secret: "ABCD" = [0x41, 0x42, 0x43, 0x44]
    // f_j(x) = s_j ^ a1_j * x with a1 = [0x11, 0x22, 0x33, 0x44]
    const s1 = formatShare(1, 1, new Uint8Array([0x50, 0x60, 0x70, 0x00]));
    const s2 = formatShare(1, 2, new Uint8Array([0x63, 0x06, 0x25, 0xcc]));
    const s3 = formatShare(1, 3, new Uint8Array([0x72, 0x24, 0x16, 0x88]));

    const expected = new Uint8Array([0x41, 0x42, 0x43, 0x44]);

    expect(combine([s1, s2])).toEqual(expected);
    expect(combine([s1, s3])).toEqual(expected);
    expect(combine([s2, s3])).toEqual(expected);
    expect(combine([s3, s1, s2])).toEqual(expected);
  });

  it("reconstructs known 3-of-4 quadratic polynomial vector across every 3-share subset", () => {
    // f(x) = 0xab ^ 0x57*x ^ 0x13*x^2 over GF(256)
    const s1 = formatShare(2, 1, new Uint8Array([0xef]));
    const s2 = formatShare(2, 2, new Uint8Array([0x49]));
    const s3 = formatShare(2, 3, new Uint8Array([0x0d]));
    const s4 = formatShare(2, 4, new Uint8Array([0xc7]));
    const expected = new Uint8Array([0xab]);

    expect(combine([s1, s2, s3])).toEqual(expected);
    expect(combine([s1, s2, s4])).toEqual(expected);
    expect(combine([s1, s3, s4])).toEqual(expected);
    expect(combine([s2, s3, s4])).toEqual(expected);
    expect(combine([s1, s2, s3, s4])).toEqual(expected);
  });

  it("splits and reconstructs random 256-bit DEKs for 3-of-5 thresholds", () => {
    const dek = new Uint8Array(32);
    globalThis.crypto.getRandomValues(dek);

    const shares = split(dek, 5, 3, 1);
    expect(shares).toHaveLength(5);
    for (let i = 0; i < 5; i++) {
      expect(shares[i].startsWith(`PSILY-v1-e1-idx${i + 1}-`)).toBe(true);
      expect(parseShare(shares[i]).index).toBe(i + 1);
    }

    // Any 3 shares reconstruct the exact DEK
    expect(combine([shares[0], shares[2], shares[4]])).toEqual(dek);
    expect(combine([shares[4], shares[3], shares[1]])).toEqual(dek);

    // Fewer than M=3 shares do NOT reconstruct the secret
    expect(combine([shares[0], shares[1]])).not.toEqual(dek);
  });

  it("detects single-character typos via embedded checksum", () => {
    const dek = new Uint8Array(32).fill(0x5a);
    const shares = split(dek, 3, 2, 1);
    const original = shares[0];

    // Flip one hex character inside the payload
    const parts = original.split("-");
    const payload = parts[4];
    const flippedChar = payload[0] === "0" ? "1" : "0";
    const corrupted = `${parts[0]}-${parts[1]}-${parts[2]}-${parts[3]}-${flippedChar}${payload.slice(1)}-${parts[5]}`;

    expect(() => parseShare(corrupted)).toThrow(ShareError);
    try {
      parseShare(corrupted);
    } catch (err) {
      expect((err as ShareError).code).toBe("TYPO_CHECKSUM");
    }
  });

  it("rejects duplicate indices, epoch mismatches, and single-share combine", () => {
    const dek = new Uint8Array(32).fill(0x33);
    const e1 = split(dek, 3, 2, 1);
    const e2 = split(dek, 3, 2, 2);

    expect(() => combine([e1[0]])).toThrow(/At least 2/);
    expect(() => combine([e1[0], e1[0]])).toThrow(/Duplicate recovery key/);
    expect(() => combine([e1[0], e2[1]])).toThrow(/different key rotation epochs/);
  });
});
