import { useMemo, useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, Printer, RefreshCw, X } from "lucide-react";
import { api, ApiError } from "../api/client";
import {
  DEFAULT_ARGON2_PARAMS,
  generateDEK,
  reencryptItemsForRotation,
  wrapDEK,
} from "../crypto/envelope";
import { evaluatePassphrase } from "../crypto/passphrase";
import { split } from "../crypto/shamir";
import type { Vault } from "../types";
import { ShareCard } from "./ShareCard";

interface RotateKeysModalProps {
  vault: Vault;
  currentDek: Uint8Array;
  onClose: () => void;
  onRotated: (updatedVault: Vault, newDek: Uint8Array) => void;
}

export function RotateKeysModal({
  vault,
  currentDek,
  onClose,
  onRotated,
}: RotateKeysModalProps) {
  const [thresholdM, setThresholdM] = useState(vault.threshold_m);
  const [totalSharesN, setTotalSharesN] = useState(vault.total_shares_n);
  const [trustees, setTrustees] = useState(
    vault.trustees.map((t) => ({ name: t.name, email: t.email })),
  );
  const [passphrase, setPassphrase] = useState("");
  const [confirmPassphrase, setConfirmPassphrase] = useState("");
  const [rotating, setRotating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [rotatedVault, setRotatedVault] = useState<Vault | null>(null);
  const [newShares, setNewShares] = useState<string[]>([]);
  const [newDekHolder, setNewDekHolder] = useState<Uint8Array | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);

  const strength = useMemo(() => evaluatePassphrase(passphrase), [passphrase]);

  const handleTotalSharesChange = (nextN: number) => {
    const clampedN = Math.max(2, Math.min(10, nextN));
    setTotalSharesN(clampedN);
    if (thresholdM > clampedN) setThresholdM(clampedN);
    setTrustees((prev) => {
      if (clampedN > prev.length) {
        return [
          ...prev,
          ...Array.from({ length: clampedN - prev.length }, () => ({ name: "", email: "" })),
        ];
      }
      return prev.slice(0, clampedN);
    });
  };

  const handleRotate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!strength.meetsMinimum) {
      setError("Passphrase must reach strength score 3/4 or higher.");
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setError("Passphrases do not match.");
      return;
    }
    for (let i = 0; i < trustees.length; i++) {
      if (!trustees[i].name.trim() || !trustees[i].email.trim()) {
        setError(`Please enter name and email for Trustee #${i + 1}.`);
        return;
      }
    }

    setRotating(true);
    let dekNew: Uint8Array | null = null;
    try {
      const nextEpoch = vault.share_epoch + 1;
      dekNew = generateDEK();

      const reencryptedItems = await reencryptItemsForRotation(
        currentDek,
        dekNew,
        vault.items,
      );
      const wrapped = await wrapDEK(dekNew, passphrase, DEFAULT_ARGON2_PARAMS);
      const shares = split(dekNew, totalSharesN, thresholdM, nextEpoch);

      const updated = await api.rotateVault({
        expected_share_epoch: vault.share_epoch,
        threshold_m: thresholdM,
        total_shares_n: totalSharesN,
        wrapped_dek: wrapped.wrappedDek,
        dek_salt: wrapped.dekSalt,
        argon2_params: wrapped.argon2Params,
        trustees: trustees.map((t, idx) => ({
          name: t.name.trim(),
          email: t.email.trim(),
          share_index: idx + 1,
        })),
        items: reencryptedItems,
      });

      setNewShares(shares);
      setRotatedVault(updated);
      setNewDekHolder(dekNew);
      dekNew = null;
    } catch (err) {
      if (dekNew) dekNew.fill(0);
      setError(err instanceof ApiError ? err.message : (err as Error).message);
    } finally {
      setRotating(false);
    }
  };

  const finishRotation = () => {
    if (!rotatedVault || !newDekHolder) return;
    currentDek.fill(0);
    onRotated(rotatedVault, newDekHolder);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#281b1e]/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="gbh-surface rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
        <div className="no-print flex items-start justify-between gap-4 border-b border-[#c59b57]/40 pb-4">
          <div>
            <h2 className="font-serif-display text-3xl font-bold text-[#6d1f32] flex items-center gap-2">
              <RefreshCw className="w-5 h-5 text-[#8c6b3b]" />
              Rotate Vault Key &amp; Trustee Shares
            </h2>
            <p className="text-xs text-[#6d4f54] mt-1">
              Current Epoch {vault.share_epoch} → New Epoch {vault.share_epoch + 1}
            </p>
          </div>
          {!rotatedVault && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full text-[#6d4f54] hover:bg-[#f4e0de] cursor-pointer"
              aria-label="Close rotation modal"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="no-print rounded-2xl border border-[#c59b57] bg-[#f4e0de]/55 p-3.5 text-xs text-[#6d1f32] flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#b45309]" />
          <div className="space-y-1">
            <p className="font-semibold">Rotation generates a fresh 256-bit DEK (future updates only)</p>
            <p className="text-[#4a3539]">
              All {vault.items.length} vault item(s) will be re-encrypted client-side under a new DEK, server ciphertext will be overwritten, and Epoch {vault.share_epoch} unlock links will be revoked. Rotation protects future updates and un-downloaded server ciphertext only — any older snapshot already downloaded + Epoch {vault.share_epoch} shares can still decrypt that old snapshot.
            </p>
          </div>
        </div>

        {!rotatedVault ? (
          <form onSubmit={handleRotate} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#f4e0de]/40 border border-[#c59b57]/55 rounded-2xl p-4">
              <div>
                <label className="block text-xs font-medium text-[#6d1f32] mb-1">
                  New Threshold (M)
                </label>
                <select
                  value={thresholdM}
                  onChange={(e) => setThresholdM(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#c59b57]/75 bg-[#fffdf9] px-3 py-2 text-sm text-[#281b1e]"
                >
                  {Array.from({ length: totalSharesN - 1 }, (_, i) => i + 2).map((m) => (
                    <option key={m} value={m}>
                      {m} trustees required
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6d1f32] mb-1">
                  Total Trustees (N)
                </label>
                <select
                  value={totalSharesN}
                  onChange={(e) => handleTotalSharesChange(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#c59b57]/75 bg-[#fffdf9] px-3 py-2 text-sm text-[#281b1e]"
                >
                  {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n} value={n}>
                      {n} total trustees
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2.5">
              <span className="text-xs font-medium text-[#6d1f32] block">
                New Epoch {vault.share_epoch + 1} Trustees
              </span>
              {trustees.map((t, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-[#c59b57]/55 p-3 bg-[#fffdf9]"
                >
                  <input
                    type="text"
                    required
                    value={t.name}
                    onChange={(e) =>
                      setTrustees((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row)),
                      )
                    }
                    placeholder={`Trustee #${idx + 1} name`}
                    className="rounded-xl border border-[#c59b57]/65 bg-white px-3 py-2 text-sm text-[#281b1e]"
                  />
                  <input
                    type="email"
                    required
                    value={t.email}
                    onChange={(e) =>
                      setTrustees((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, email: e.target.value } : row)),
                      )
                    }
                    placeholder={`trustee${idx + 1}@example.com`}
                    className="rounded-xl border border-[#c59b57]/65 bg-white px-3 py-2 text-sm text-[#281b1e]"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#6d1f32] mb-1">
                  Wrap New DEK with Vault Passphrase (score {strength.score}/4)
                </label>
                <input
                  type="password"
                  required
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Enter strong passphrase"
                  className="w-full rounded-xl border border-[#c59b57]/75 bg-[#fffdf9] px-3 py-2 text-sm text-[#281b1e]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6d1f32] mb-1">
                  Confirm Passphrase
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassphrase}
                  onChange={(e) => setConfirmPassphrase(e.target.value)}
                  placeholder="Re-enter passphrase"
                  className="w-full rounded-xl border border-[#c59b57]/75 bg-[#fffdf9] px-3 py-2 text-sm text-[#281b1e]"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2.5 text-xs text-[#991b1b]">
                {error}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={rotating}
                className="px-4 py-2 rounded-full border border-[#c59b57] bg-[#fffdf9] text-xs font-semibold text-[#6d1f32] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={rotating}
                className="gbh-cta-pill px-5 py-2 rounded-full font-futura text-xs uppercase tracking-[0.12em] font-semibold disabled:opacity-60 cursor-pointer"
              >
                {rotating
                  ? "Generating New DEK & Re-encrypting..."
                  : `Rotate to Epoch ${vault.share_epoch + 1}`}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-5">
            <div className="no-print rounded-2xl border border-[#c59b57] bg-[#f4e0de]/55 p-4 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-[#6d1f32]">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Rotated to <strong>Epoch {rotatedVault.share_epoch}</strong> with a fresh DEK. Distribute these new Share Cards and discard previous Epoch {rotatedVault.share_epoch - 1} cards.
                </span>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#fffdf9] border border-[#c59b57] text-xs font-semibold text-[#6d1f32] shrink-0 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print Cards
              </button>
            </div>

            <div className="space-y-3">
              {rotatedVault.trustees.map((t, idx) => (
                <ShareCard
                  key={t.id}
                  vaultTitle={rotatedVault.title}
                  trusteeName={t.name}
                  trusteeEmail={t.email}
                  shareIndex={t.share_index}
                  thresholdM={rotatedVault.threshold_m}
                  totalSharesN={rotatedVault.total_shares_n}
                  shareString={newShares[idx] ?? ""}
                  unlockUrl={`${window.location.origin}/unlock/${t.unlock_token}`}
                />
              ))}
            </div>

            <div className="no-print space-y-3 border-t border-[#c59b57]/40 pt-4">
              <label className="flex items-start gap-2.5 text-xs text-[#281b1e] cursor-pointer">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(e) => setAcknowledged(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#6d1f32]"
                />
                <span>
                  I have saved the new Epoch {rotatedVault.share_epoch} Share Cards for my trustees.
                </span>
              </label>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!acknowledged}
                  onClick={finishRotation}
                  className="gbh-cta-pill px-6 py-2.5 rounded-full font-futura text-xs uppercase tracking-[0.12em] font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
