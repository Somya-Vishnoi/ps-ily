import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Lock, Printer, ShieldAlert, Users } from "lucide-react";
import { api, ApiError } from "../api/client";
import { ShareCard } from "../components/ShareCard";
import {
  DEFAULT_ARGON2_PARAMS,
  generateDEK,
  wrapDEK,
} from "../crypto/envelope";
import { evaluatePassphrase } from "../crypto/passphrase";
import { split } from "../crypto/shamir";
import type { Vault } from "../types";

interface SetupWizardPageProps {
  onVaultCreated: (vault: Vault, dek: Uint8Array) => void;
}

interface TrusteeDraft {
  name: string;
  email: string;
}

const SCORE_LABELS = ["Very Weak", "Weak", "Fair", "Good", "Strong"] as const;
const SCORE_COLORS = [
  "bg-[#dc2626]",
  "bg-[#ea580c]",
  "bg-[#ca8a04]",
  "bg-[#2f5d50]",
  "bg-[#15803d]",
] as const;

export function SetupWizardPage({ onVaultCreated }: SetupWizardPageProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Step 1: Basics & schedule
  const [title, setTitle] = useState("My Digital Legacy Vault");
  const [checkinDays, setCheckinDays] = useState(14);
  const [graceDays, setGraceDays] = useState(5);
  const [secondaryEmail, setSecondaryEmail] = useState("");

  // Step 2: Vault encryption passphrase
  const [passphrase, setPassphrase] = useState("");
  const [confirmPassphrase, setConfirmPassphrase] = useState("");

  // Step 3: M-of-N Trustees
  const [thresholdM, setThresholdM] = useState(2);
  const [totalSharesN, setTotalSharesN] = useState(3);
  const [trustees, setTrustees] = useState<TrusteeDraft[]>([
    { name: "", email: "" },
    { name: "", email: "" },
    { name: "", email: "" },
  ]);

  // Step 4: Sealed state
  const [sealing, setSealing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdVault, setCreatedVault] = useState<Vault | null>(null);
  const [generatedShares, setGeneratedShares] = useState<string[]>([]);
  const [inMemoryDek, setInMemoryDek] = useState<Uint8Array | null>(null);
  const [confirmedSaved, setConfirmedSaved] = useState(false);

  const strength = useMemo(() => evaluatePassphrase(passphrase), [passphrase]);

  const handleTotalSharesChange = (nextN: number) => {
    const clampedN = Math.max(2, Math.min(10, nextN));
    setTotalSharesN(clampedN);
    if (thresholdM > clampedN) {
      setThresholdM(clampedN);
    }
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

  const updateTrustee = (idx: number, field: keyof TrusteeDraft, value: string) => {
    setTrustees((prev) => prev.map((t, i) => (i === idx ? { ...t, [field]: value } : t)));
  };

  const validateStep3AndSeal = async () => {
    setError(null);
    for (let i = 0; i < trustees.length; i++) {
      if (!trustees[i].name.trim() || !trustees[i].email.trim()) {
        setError(`Please enter both name and email for Trustee #${i + 1}.`);
        return;
      }
    }

    setSealing(true);
    try {
      // 1. Generate random 256-bit DEK in browser RAM
      const dek = generateDEK();

      // 2. Wrap DEK using Argon2id WASM + AES-256-GCM
      const wrapped = await wrapDEK(dek, passphrase, DEFAULT_ARGON2_PARAMS);

      // 3. Split DEK into N Shamir shares over GF(256) with threshold M
      const shares = split(dek, totalSharesN, thresholdM, 1);

      // 4. Send ONLY wrapped_dek, salt, params, and trustee contact metadata to server
      const vault = await api.createVault({
        title: title.trim(),
        checkin_interval_days: checkinDays,
        grace_period_days: graceDays,
        threshold_m: thresholdM,
        total_shares_n: totalSharesN,
        wrapped_dek: wrapped.wrappedDek,
        dek_salt: wrapped.dekSalt,
        argon2_params: wrapped.argon2Params,
        secondary_contact_email: secondaryEmail.trim() ? secondaryEmail.trim() : null,
        trustees: trustees.map((t, idx) => ({
          name: t.name.trim(),
          email: t.email.trim(),
          share_index: idx + 1,
        })),
      });

      setGeneratedShares(shares);
      setCreatedVault(vault);
      setInMemoryDek(dek);
      setStep(4);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : (err as Error).message);
    } finally {
      setSealing(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="no-print space-y-2">
        <h1 className="font-serif-display text-4xl text-[#1f2421]">Create Your Legacy Vault</h1>
        <p className="text-sm text-[#555d58]">
          Step {step} of 4 · Everything is encrypted in your browser before touching the server.
        </p>
        <div className="flex gap-2 pt-2">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                n <= step ? "bg-[#2f5d50]" : "bg-[#e6e1d6]"
              }`}
            />
          ))}
        </div>
      </div>

      {step === 1 && (
        <div className="rounded-2xl border border-[#e6e1d6] bg-white p-6 space-y-5">
          <h2 className="font-serif-display text-2xl">1. Vault Name & Check-in Schedule</h2>

          <div>
            <label className="block text-xs font-medium text-[#4a524d] mb-1">Vault Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-[#d9d2c5] px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4a524d] mb-1">
                Check-in Interval (days)
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={checkinDays}
                onChange={(e) => setCheckinDays(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-lg border border-[#d9d2c5] px-3.5 py-2.5 text-sm"
              />
              <p className="text-[11px] text-[#6b726d] mt-1">
                How often you must confirm you are active.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4a524d] mb-1">
                Grace Window (days)
              </label>
              <input
                type="number"
                min={1}
                max={90}
                value={graceDays}
                onChange={(e) => setGraceDays(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-lg border border-[#d9d2c5] px-3.5 py-2.5 text-sm"
              />
              <p className="text-[11px] text-[#6b726d] mt-1">
                Extra safety buffer before trustees are notified.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4a524d] mb-1">
              Secondary Escalation Email (optional)
            </label>
            <input
              type="email"
              value={secondaryEmail}
              onChange={(e) => setSecondaryEmail(e.target.value)}
              placeholder="trusted-friend@example.com"
              className="w-full rounded-lg border border-[#d9d2c5] px-3.5 py-2.5 text-sm"
            />
            <p className="text-[11px] text-[#6b726d] mt-1">
              Alerted during the grace window to prevent accidental false triggers if you lose access to your primary inbox.
            </p>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => {
                if (!title.trim()) {
                  setError("Vault title cannot be empty.");
                  return;
                }
                setError(null);
                setStep(2);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2f5d50] text-white text-sm font-semibold hover:bg-[#254b40] cursor-pointer"
            >
              Continue <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="rounded-2xl border border-[#e6e1d6] bg-white p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-serif-display text-2xl">2. Vault Encryption Passphrase</h2>
              <p className="text-xs text-[#6b726d] mt-1">
                Used to wrap your vault key locally with Argon2id so you can sign in and edit letters later without re-issuing trustee shares.
              </p>
            </div>
            <Lock className="w-5 h-5 text-[#2f5d50] shrink-0" />
          </div>

          <div className="rounded-xl border border-[#efe7d6] bg-[#fdfaf2] p-3.5 text-xs text-[#695226] flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              We enforce a minimum passphrase strength score of 3/4 via <span className="font-mono-code">zxcvbn</span>. Weak passphrases remain vulnerable to offline brute-force if the database leaks.
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#4a524d] mb-1">
                Vault Passphrase
              </label>
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="e.g. cedar-lantern-harbor-94-voyage"
                className="w-full rounded-lg border border-[#d9d2c5] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#555d58]">
                  Strength:{" "}
                  <strong className={strength.meetsMinimum ? "text-[#2f5d50]" : "text-[#b45309]"}>
                    {SCORE_LABELS[strength.score]} ({strength.score}/4)
                  </strong>
                </span>
                <span className="text-[#6b726d]">Est. offline crack: {strength.crackTimesDisplay}</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[0, 1, 2, 3].map((bar) => (
                  <div
                    key={bar}
                    className={`h-1.5 rounded-full ${
                      bar <= strength.score && passphrase.length > 0
                        ? SCORE_COLORS[strength.score]
                        : "bg-[#e6e1d6]"
                    }`}
                  />
                ))}
              </div>
              {strength.warning && (
                <p className="text-xs text-[#b45309]">{strength.warning}</p>
              )}
              {strength.suggestions.length > 0 && !strength.meetsMinimum && (
                <p className="text-xs text-[#6b726d]">{strength.suggestions.join(" ")}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4a524d] mb-1">
                Confirm Vault Passphrase
              </label>
              <input
                type="password"
                value={confirmPassphrase}
                onChange={(e) => setConfirmPassphrase(e.target.value)}
                placeholder="Re-enter passphrase"
                className="w-full rounded-lg border border-[#d9d2c5] px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2.5 text-xs text-[#991b1b]">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep(1);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#d9d2c5] text-sm font-medium text-[#4a524d] hover:bg-[#f5f2eb] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              type="button"
              onClick={() => {
                if (!strength.meetsMinimum) {
                  setError("Passphrase must reach strength score 3/4 or higher.");
                  return;
                }
                if (passphrase !== confirmPassphrase) {
                  setError("Passphrases do not match.");
                  return;
                }
                setError(null);
                setStep(3);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2f5d50] text-white text-sm font-semibold hover:bg-[#254b40] cursor-pointer"
            >
              Continue <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="rounded-2xl border border-[#e6e1d6] bg-white p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-serif-display text-2xl">3. Trusted Circle (M-of-N Shares)</h2>
              <p className="text-xs text-[#6b726d] mt-1">
                Your 256-bit vault key will be split over GF(256) in your browser. Any M trustees can reconstruct it; fewer than M reveal zero bits.
              </p>
            </div>
            <Users className="w-5 h-5 text-[#2f5d50] shrink-0" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#faf8f4] border border-[#e6e1d6] rounded-xl p-4">
            <div>
              <label className="block text-xs font-medium text-[#4a524d] mb-1">
                Required Threshold (M)
              </label>
              <select
                value={thresholdM}
                onChange={(e) => setThresholdM(Number(e.target.value))}
                className="w-full rounded-lg border border-[#d9d2c5] bg-white px-3 py-2 text-sm"
              >
                {Array.from({ length: totalSharesN - 1 }, (_, i) => i + 2).map((m) => (
                  <option key={m} value={m}>
                    {m} trustees required
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4a524d] mb-1">
                Total Trustees (N)
              </label>
              <select
                value={totalSharesN}
                onChange={(e) => handleTotalSharesChange(Number(e.target.value))}
                className="w-full rounded-lg border border-[#d9d2c5] bg-white px-3 py-2 text-sm"
              >
                {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <option key={n} value={n}>
                    {n} total trustees
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-3">
            {trustees.map((t, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-[#ede8de] p-3.5 bg-[#fcfbf8]"
              >
                <div>
                  <label className="block text-[11px] font-medium text-[#6b726d] mb-1">
                    Trustee #{idx + 1} Name
                  </label>
                  <input
                    type="text"
                    value={t.name}
                    onChange={(e) => updateTrustee(idx, "name", e.target.value)}
                    placeholder={`Trustee ${idx + 1}`}
                    className="w-full rounded-lg border border-[#d9d2c5] bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6b726d] mb-1">
                    Trustee #{idx + 1} Email
                  </label>
                  <input
                    type="email"
                    value={t.email}
                    onChange={(e) => updateTrustee(idx, "email", e.target.value)}
                    placeholder={`trustee${idx + 1}@example.com`}
                    className="w-full rounded-lg border border-[#d9d2c5] bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>
            ))}
          </div>

          {error && (
            <div className="rounded-lg bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2.5 text-xs text-[#991b1b]">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep(2);
              }}
              disabled={sealing}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#d9d2c5] text-sm font-medium text-[#4a524d] hover:bg-[#f5f2eb] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              type="button"
              onClick={validateStep3AndSeal}
              disabled={sealing}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2f5d50] text-white text-sm font-semibold hover:bg-[#254b40] disabled:opacity-60 cursor-pointer"
            >
              {sealing ? "Deriving Argon2id Key & Sealing..." : "Generate Keys & Seal Vault"}
            </button>
          </div>
        </div>
      )}

      {step === 4 && createdVault && inMemoryDek && (
        <div className="space-y-6">
          <div className="no-print rounded-2xl border border-[#b7dccb] bg-[#edf6f2] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#1f4d3f] shrink-0 mt-0.5" />
              <div>
                <h2 className="font-serif-display text-2xl text-[#1f4d3f]">
                  Vault Sealed — Distribute Trustee Share Cards
                </h2>
                <p className="text-xs text-[#265c4b] mt-1 leading-relaxed">
                  These recovery keys were generated in your browser and <strong>were NOT sent to the server</strong>. Print or save each card now and hand them to your trustees separately from their unlock links.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-[#b7dccb] text-xs font-semibold text-[#1f4d3f] hover:bg-[#f8fcfa] shrink-0 cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Print Share Cards
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {createdVault.trustees.map((trustee, idx) => (
              <ShareCard
                key={trustee.id}
                vaultTitle={createdVault.title}
                trusteeName={trustee.name}
                trusteeEmail={trustee.email}
                shareIndex={trustee.share_index}
                thresholdM={createdVault.threshold_m}
                totalSharesN={createdVault.total_shares_n}
                shareString={generatedShares[idx] ?? ""}
                unlockUrl={`${window.location.origin}/unlock/${trustee.unlock_token}`}
              />
            ))}
          </div>

          <div className="no-print rounded-2xl border border-[#e6e1d6] bg-white p-5 space-y-4">
            <label className="flex items-start gap-3 text-sm text-[#1f2421] cursor-pointer">
              <input
                type="checkbox"
                checked={confirmedSaved}
                onChange={(e) => setConfirmedSaved(e.target.checked)}
                className="mt-1 w-4 h-4 accent-[#2f5d50]"
              />
              <span>
                I understand the server never stores these Shamir shares, and I have copied or printed the Share Cards above for my trustees.
              </span>
            </label>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={!confirmedSaved}
                onClick={() => onVaultCreated(createdVault, inMemoryDek)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2f5d50] text-white text-sm font-semibold hover:bg-[#254b40] disabled:opacity-40 transition-colors cursor-pointer"
              >
                Open Vault Dashboard <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
