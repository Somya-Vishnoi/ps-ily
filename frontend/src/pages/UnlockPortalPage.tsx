import { useEffect, useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  KeyRound,
  Lock,
  Plus,
  Printer,
  Trash2,
} from "lucide-react";
import { api, ApiError } from "../api/client";
import { decryptItem, type VaultItemPlaintext } from "../crypto/envelope";
import { combine, parseShare, ShareError } from "../crypto/shamir";
import type { EncryptedVaultItem, UnlockPayload } from "../types";

interface DecryptedMessage {
  id: string;
  item_type: "letter" | "instruction";
  plaintext: VaultItemPlaintext;
}

function getPlainEnglishShareHint(input: string): {
  status: "empty" | "valid" | "error";
  message?: string;
  index?: number;
  epoch?: number;
} {
  if (!input.trim()) {
    return { status: "empty" };
  }
  try {
    const parsed = parseShare(input);
    return {
      status: "valid",
      index: parsed.index,
      epoch: parsed.epoch,
      message: `Key #${parsed.index} looks valid.`,
    };
  } catch (err) {
    if (err instanceof ShareError) {
      if (err.code === "TYPO_CHECKSUM") {
        return {
          status: "error",
          message:
            "There looks like a small typo in this recovery key. Please double-check every character.",
        };
      }
      return {
        status: "error",
        message: "Please paste the full recovery key starting with PSILY-v1-...",
      };
    }
    return { status: "error", message: "Please check this recovery key." };
  }
}

export function UnlockPortalPage() {
  const { token = "" } = useParams<{ token: string }>();
  const [payload, setPayload] = useState<UnlockPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [gateStatus, setGateStatus] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [shareInputs, setShareInputs] = useState<string[]>(["", ""]);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const [messages, setMessages] = useState<DecryptedMessage[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setGateStatus(null);

    api
      .getUnlockPayload(token)
      .then((res) => {
        if (cancelled) return;
        setPayload(res);
        setShareInputs(Array.from({ length: res.threshold_m }, () => ""));
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError) {
          setGateStatus(err.status);
          setLoadError(err.message);
        } else {
          setLoadError("Unable to reach the vault right now.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!payload) return;
    setUnlockError(null);

    const nonEmpty = shareInputs.map((s) => s.trim()).filter(Boolean);
    if (nonEmpty.length < payload.threshold_m) {
      setUnlockError(
        `Please enter at least ${payload.threshold_m} recovery keys to unlock this vault.`,
      );
      return;
    }

    setUnlocking(true);
    let reconstructedKey: Uint8Array | null = null;
    try {
      reconstructedKey = combine(nonEmpty);
      const decrypted: DecryptedMessage[] = await Promise.all(
        payload.items.map(async (item: EncryptedVaultItem) => ({
          id: item.id,
          item_type: item.item_type,
          plaintext: await decryptItem(reconstructedKey as Uint8Array, item),
        })),
      );

      await api.completeUnlock(token);
      setMessages(decrypted);
    } catch (err) {
      if (err instanceof ShareError) {
        if (err.code === "TYPO_CHECKSUM") {
          setUnlockError(
            "One of the recovery keys has a typo. Look for the highlighted key below and verify each character.",
          );
        } else if (err.code === "DUPLICATE_INDEX") {
          setUnlockError(
            "The same trustee key was entered twice. Each key must come from a different trustee.",
          );
        } else if (err.code === "EPOCH_MISMATCH") {
          setUnlockError(
            "These recovery keys come from different key batches and cannot be combined.",
          );
        } else {
          setUnlockError(err.message);
        }
      } else {
        setUnlockError(
          `Those ${nonEmpty.length} recovery keys could not unlock the vault. Please check that every trustee entered their exact key.`,
        );
      }
    } finally {
      if (reconstructedKey) {
        reconstructedKey.fill(0);
      }
      setUnlocking(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto py-12 text-center text-sm text-[#6b726d]">
        Checking vault release status...
      </div>
    );
  }

  if (gateStatus === 403) {
    return (
      <div className="max-w-xl mx-auto py-8 animate-curtain">
        <div className="gbh-surface rounded-3xl p-7 space-y-4">
          <div className="w-10 h-10 rounded-full bg-[#6d1f32] border border-[#c59b57] text-[#f6e0b5] flex items-center justify-center">
            <Lock className="w-4 h-4" />
          </div>
          <h1 className="font-serif-display text-3xl font-bold text-[#6d1f32]">
            These Letters Are Still Sealed
          </h1>
          <p className="text-sm text-[#4a3539] leading-relaxed">
            Everything is okay — the owner is still checking in regularly, so these keepsake letters remain sealed for now. Please keep your recovery key card in a safe place until it&apos;s needed.
          </p>
          <p className="text-xs text-[#6d4f54] pt-2 border-t border-[#c59b57]/35">
            Not a legal will / not legally binding.
          </p>
        </div>
      </div>
    );
  }

  if (loadError || !payload) {
    return (
      <div className="max-w-xl mx-auto py-8">
        <div className="rounded-2xl border border-[#fecaca] bg-white p-7 space-y-3">
          <div className="flex items-center gap-2 text-[#991b1b]">
            <AlertCircle className="w-5 h-5" />
            <h1 className="font-serif-display text-2xl">Recovery Link Not Found</h1>
          </div>
          <p className="text-sm text-[#4a524d]">{loadError ?? "This recovery link is invalid."}</p>
        </div>
      </div>
    );
  }

  if (messages) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="no-print rounded-2xl border border-[#b7dccb] bg-[#edf6f2] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#1f4d3f] shrink-0 mt-0.5" />
            <div>
              <h1 className="font-serif-display text-3xl text-[#1f4d3f]">
                {payload.vault_title}
              </h1>
              <p className="text-xs text-[#265c4b] mt-1">
                Opened privately in your browser. Not a legal will / not legally binding.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-[#b7dccb] text-xs font-semibold text-[#1f4d3f] cursor-pointer shrink-0"
          >
            <Printer className="w-4 h-4" /> Print Letters
          </button>
        </div>

        {messages.length === 0 ? (
          <div className="rounded-2xl border border-[#e6e1d6] bg-white p-8 text-center text-sm text-[#6b726d]">
            This vault was unlocked successfully, and it contains no letters or instructions.
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((msg, idx) => (
              <article
                key={msg.id}
                style={{ animationDelay: `${idx * 90}ms` }}
                className="animate-fade-up print-only-cards rounded-2xl border-2 border-[#c59b57]/60 bg-[#fbf6ee] p-6 space-y-3 shadow-md transition-transform duration-300 hover:-translate-y-0.5"
              >
                <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-semibold text-[#2f5d50]">
                  <FileText className="w-3.5 h-3.5" />
                  {msg.item_type === "letter" ? "Personal Letter" : "Practical Instruction"}
                </div>
                <h2 className="font-serif-display text-3xl text-[#1f2421]">
                  {msg.plaintext.title}
                </h2>
                {msg.plaintext.recipient && (
                  <p className="text-xs text-[#6b726d]">Addressed to: {msg.plaintext.recipient}</p>
                )}
                <div className="text-sm text-[#2c332f] whitespace-pre-wrap leading-relaxed pt-2 border-t border-[#efeae0]">
                  {msg.plaintext.body}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-curtain">
      <div className="gbh-surface rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#c97b4b]">
            <KeyRound className="w-4 h-4" /> Open Sealed Keepsake Letters
          </div>
          <h1 className="font-serif-display text-3xl sm:text-4xl text-[#252a27]">
            Hello {payload.trustee_name}
          </h1>
          <p className="text-sm text-[#4a524d] leading-relaxed">
            Someone you love left <strong>&ldquo;{payload.vault_title}&rdquo;</strong> to be shared with you. To open the letters inside together, any{" "}
            <strong>{payload.threshold_m} of the {payload.total_shares_n} trusted people</strong> can enter their recovery keys below.
          </p>
          <p className="text-xs text-[#6b726d]">
            Everything opens quietly inside this browser window — your recovery keys stay with you. Not a legal will / not legally binding.
          </p>
        </div>

        <form onSubmit={handleUnlock} className="space-y-4">
          {shareInputs.map((val, idx) => {
            const hint = getPlainEnglishShareHint(val);
            return (
              <div key={idx} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#4a524d]">
                    Trustee Recovery Key #{idx + 1}
                  </label>
                  {shareInputs.length > payload.threshold_m && (
                    <button
                      type="button"
                      onClick={() =>
                        setShareInputs((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-xs text-[#6b726d] hover:text-[#991b1b] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Remove
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  value={val}
                  onChange={(e) =>
                    setShareInputs((prev) =>
                      prev.map((item, i) => (i === idx ? e.target.value : item)),
                    )
                  }
                  placeholder="Paste recovery key (PSILY-v1-...)"
                  className={`w-full rounded-lg border px-3.5 py-2.5 text-xs font-mono-code focus:outline-none focus:ring-2 ${
                    hint.status === "error"
                      ? "border-[#fca5a5] bg-[#fef2f2]/40 focus:ring-[#dc2626]/20"
                      : hint.status === "valid"
                        ? "border-[#86efac] bg-[#f0fdf4]/40 focus:ring-[#2f5d50]/20"
                        : "border-[#d9d2c5] focus:ring-[#2f5d50]/20"
                  }`}
                />

                {hint.status === "valid" && (
                  <p className="text-xs text-[#15803d] flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {hint.message}
                  </p>
                )}
                {hint.status === "error" && (
                  <p className="text-xs text-[#b91c1c] flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {hint.message}
                  </p>
                )}
              </div>
            );
          })}

          {shareInputs.length < payload.total_shares_n && (
            <button
              type="button"
              onClick={() => setShareInputs((prev) => [...prev, ""])}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2f5d50] hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add another recovery key slot
            </button>
          )}

          {unlockError && (
            <div className="rounded-xl bg-[#fef2f2] border border-[#fecaca] p-3.5 text-xs text-[#991b1b]">
              {unlockError}
            </div>
          )}

          <button
            type="submit"
            disabled={unlocking}
            className="gbh-cta-pill w-full h-12 px-4 rounded-full font-futura text-xs uppercase tracking-[0.18em] font-semibold disabled:opacity-60 cursor-pointer"
          >
            {unlocking ? "Opening Letters..." : "Unlock Vault"}
          </button>
        </form>
      </div>
    </div>
  );
}
