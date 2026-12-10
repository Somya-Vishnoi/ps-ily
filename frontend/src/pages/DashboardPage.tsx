import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FastForward,
  FileText,
  KeyRound,
  Lock,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Unlock,
  Users,
} from "lucide-react";
import { api, ApiError } from "../api/client";
import { AuditLogPanel } from "../components/AuditLogPanel";
import { EmailOutboxPanel } from "../components/EmailOutboxPanel";
import { VaultInspector } from "../components/VaultInspector";
import {
  decryptItem,
  encryptItem,
  unwrapDEK,
  type VaultItemPlaintext,
} from "../crypto/envelope";
import {
  buildRecoveryKitHtml,
  PUBLISHED_RECOVERY_KIT_TEMPLATE_SHA256,
} from "../crypto/recoveryKit";
import type {
  AuditVerifyResult,
  EncryptedVaultItem,
  ItemType,
  Vault,
  VaultStatus,
} from "../types";

const RotateKeysModal = lazy(() =>
  import("../components/RotateKeysModal").then((m) => ({ default: m.RotateKeysModal })),
);

interface DashboardPageProps {
  vault: Vault;
  dek: Uint8Array | null;
  onDekUnlocked: (dek: Uint8Array) => void;
  onVaultUpdated: (vault: Vault) => void;
}

interface DecryptedRow {
  item: EncryptedVaultItem;
  plaintext?: VaultItemPlaintext;
  error?: string;
}

const STATUS_BADGE: Record<VaultStatus, string> = {
  ACTIVE: "bg-[#f4e0de] text-[#6d1f32] border-[#c59b57]",
  GRACE: "bg-[#fef3c7] text-[#92400e] border-[#d97706]/50",
  TRIGGERED: "bg-[#6d1f32] text-[#fbf5eb] border-[#c59b57]",
  UNLOCKED: "bg-[#8c6b3b] text-[#fbf5eb] border-[#c59b57]",
  PAUSED: "bg-[#ebe2db] text-[#5e4246] border-[#c59b57]/50",
};

export function DashboardPage({
  vault,
  dek,
  onDekUnlocked,
  onVaultUpdated,
}: DashboardPageProps) {
  const [passphrase, setPassphrase] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const [rows, setRows] = useState<DecryptedRow[]>([]);

  const [showComposer, setShowComposer] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemType, setItemType] = useState<ItemType>("letter");
  const [itemTitle, setItemTitle] = useState("");
  const [itemRecipient, setItemRecipient] = useState("");
  const [itemBody, setItemBody] = useState("");
  const [savingItem, setSavingItem] = useState(false);

  const [activeTab, setActiveTab] = useState<
    "items" | "trustees" | "kit" | "audit" | "outbox" | "inspector"
  >("items");
  const [showRotateModal, setShowRotateModal] = useState(false);
  const [downloadingKit, setDownloadingKit] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [copiedCheckin, setCopiedCheckin] = useState(false);
  const [copiedTrusteeId, setCopiedTrusteeId] = useState<string | null>(null);
  const [auditResult, setAuditResult] = useState<AuditVerifyResult | null>(null);
  const [verifyingAudit, setVerifyingAudit] = useState(false);

  const decryptAll = useCallback(async () => {
    if (!dek) {
      setRows(vault.items.map((item) => ({ item })));
      return;
    }
    const decrypted = await Promise.all(
      vault.items.map(async (item): Promise<DecryptedRow> => {
        try {
          const plaintext = await decryptItem(dek, item);
          return { item, plaintext };
        } catch (err) {
          return { item, error: (err as Error).message };
        }
      }),
    );
    setRows(decrypted);
  }, [dek, vault.items]);

  useEffect(() => {
    void decryptAll();
  }, [decryptAll]);

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    setUnlockError(null);
    setUnlocking(true);
    try {
      const recoveredDek = await unwrapDEK(
        vault.wrapped_dek,
        vault.dek_salt,
        vault.argon2_params,
        passphrase,
      );
      setPassphrase("");
      onDekUnlocked(recoveredDek);
    } catch (err) {
      setUnlockError((err as Error).message);
    } finally {
      setUnlocking(false);
    }
  };

  const openNewItem = (type: ItemType) => {
    setEditingItemId(null);
    setItemType(type);
    setItemTitle("");
    setItemRecipient("");
    setItemBody("");
    setShowComposer(true);
  };

  const openEditItem = (row: DecryptedRow) => {
    if (!row.plaintext) return;
    setEditingItemId(row.item.id);
    setItemType(row.item.item_type);
    setItemTitle(row.plaintext.title);
    setItemRecipient(row.plaintext.recipient ?? "");
    setItemBody(row.plaintext.body);
    setShowComposer(true);
  };

  const handleSaveItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!dek) return;
    setActionError(null);
    setSavingItem(true);
    try {
      const encrypted = await encryptItem(dek, {
        title: itemTitle.trim(),
        body: itemBody,
        recipient: itemRecipient.trim() || undefined,
      });

      if (editingItemId) {
        await api.updateItem(editingItemId, { item_type: itemType, ...encrypted });
      } else {
        await api.createItem({ item_type: itemType, ...encrypted });
      }
      const updated = await api.getVault();
      onVaultUpdated(updated);
      setShowComposer(false);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : (err as Error).message);
    } finally {
      setSavingItem(false);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    setActionError(null);
    try {
      await api.deleteItem(itemId);
      const updated = await api.getVault();
      onVaultUpdated(updated);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : (err as Error).message);
    }
  };

  const handlePauseToggle = async () => {
    setBusyAction(true);
    setActionError(null);
    try {
      const updated =
        vault.status === "PAUSED" ? await api.resumeVault() : await api.pauseVault();
      onVaultUpdated(updated);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : (err as Error).message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleSimulateTick = async (steps: number) => {
    setBusyAction(true);
    setActionError(null);
    try {
      const updated = await api.simulateTick(steps);
      onVaultUpdated(updated);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : (err as Error).message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleVerifyAudit = async () => {
    setVerifyingAudit(true);
    try {
      const res = await api.verifyAudit();
      setAuditResult(res);
    } finally {
      setVerifyingAudit(false);
    }
  };

  const handleDownloadRecoveryKit = async () => {
    setDownloadingKit(true);
    setActionError(null);
    try {
      const { html } = await buildRecoveryKitHtml(vault);
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ps-ily-recovery-kit-epoch-${vault.share_epoch}.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setDownloadingKit(false);
    }
  };

  const checkinUrl = `${window.location.origin}/checkin?t=${encodeURIComponent(vault.checkin_token)}`;
  const isLockedOut = vault.status === "TRIGGERED" || vault.status === "UNLOCKED";

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Status Banner */}
      <section className="gbh-surface rounded-3xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="font-serif-display text-3xl sm:text-4xl font-bold text-[#6d1f32]">
                {vault.title}
              </h1>
              <span
                className={`px-3 py-0.5 rounded-full border font-futura text-[11px] uppercase tracking-[0.14em] font-semibold ${STATUS_BADGE[vault.status]}`}
              >
                {vault.status}
              </span>
            </div>
            <p className="text-xs text-[#6d4f54]">
              {vault.threshold_m}-of-{vault.total_shares_n} trustee threshold · Epoch {vault.share_epoch} ·{" "}
              {vault.checkin_interval_days}-day check-in / {vault.grace_period_days}-day grace
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {(vault.status === "ACTIVE" || vault.status === "GRACE" || vault.status === "PAUSED") && (
              <button
                type="button"
                onClick={handlePauseToggle}
                disabled={busyAction}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#c59b57] bg-[#fffdf9] text-xs font-semibold text-[#6d1f32] hover:bg-[#f4e0de] cursor-pointer"
              >
                {vault.status === "PAUSED" ? (
                  <>
                    <Play className="w-3.5 h-3.5" /> Resume Switch
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" /> Pause Switch
                  </>
                )}
              </button>
            )}

            {!isLockedOut && dek && (
              <button
                type="button"
                onClick={() => setShowRotateModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#c59b57] bg-[#fffdf9] text-xs font-semibold text-[#6d1f32] hover:bg-[#f4e0de] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Rotate Shares
              </button>
            )}

            {!isLockedOut && (
              <Link
                to={`/checkin?t=${encodeURIComponent(vault.checkin_token)}`}
                className="gbh-cta-pill inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-futura text-xs uppercase tracking-[0.14em] font-semibold"
              >
                <Clock className="w-3.5 h-3.5" /> Open Check-in Page
              </Link>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-2xl bg-[#fffdf9] border border-[#c59b57]/55 p-3.5">
            <span className="text-[#6d4f54] block">Last Check-in</span>
            <strong className="text-[#281b1e] mt-1 block">
              {new Date(vault.last_checkin_at).toLocaleString()}
            </strong>
          </div>
          <div className="rounded-2xl bg-[#fffdf9] border border-[#c59b57]/55 p-3.5">
            <span className="text-[#6d4f54] block">
              {vault.status === "GRACE" ? "Grace Window Ends" : "Next Check-in Due"}
            </span>
            <strong className="text-[#281b1e] mt-1 block">
              {vault.status === "GRACE" && vault.grace_ends_at
                ? new Date(vault.grace_ends_at).toLocaleString()
                : new Date(vault.next_checkin_due_at).toLocaleString()}
            </strong>
          </div>
          <div className="rounded-2xl bg-[#fffdf9] border border-[#c59b57]/55 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[#6d4f54]">Safe Check-in URL</span>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(checkinUrl);
                  setCopiedCheckin(true);
                  setTimeout(() => setCopiedCheckin(false), 1800);
                }}
                className="inline-flex items-center gap-1 text-[#6d1f32] font-semibold hover:underline cursor-pointer"
              >
                {copiedCheckin ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedCheckin ? "Copied" : "Copy"}
              </button>
            </div>
            <span className="font-mono-code text-[11px] text-[#5e4246] mt-1 block truncate">
              {checkinUrl}
            </span>
          </div>
        </div>

        {vault.demo_mode_enabled && !isLockedOut && vault.status !== "PAUSED" && (
          <div className="rounded-2xl border border-dashed border-[#c59b57] bg-[#f4e0de]/55 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-[#6d1f32]">
              <strong className="flex items-center gap-1.5">
                <FastForward className="w-3.5 h-3.5" /> Demo Switch Fast-Forward Controls
              </strong>
              <span className="text-[#5e4246] block mt-0.5">
                Advance the switch timer in development/demo mode to test grace escalation and trustee unlock.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {vault.status === "ACTIVE" && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => handleSimulateTick(1)}
                  className="px-3.5 py-1.5 rounded-full bg-[#b45309] text-[#fbf5eb] text-xs font-semibold hover:bg-[#92400e] disabled:opacity-60 cursor-pointer"
                >
                  Simulate Overdue → Grace
                </button>
              )}
              <button
                type="button"
                disabled={busyAction}
                onClick={() => handleSimulateTick(vault.status === "ACTIVE" ? 2 : 1)}
                className="px-3.5 py-1.5 rounded-full bg-[#6d1f32] text-[#fbf5eb] border border-[#c59b57] text-xs font-semibold hover:bg-[#571726] disabled:opacity-60 cursor-pointer"
              >
                Fast-Forward → Triggered
              </button>
            </div>
          </div>
        )}

        {actionError && (
          <div className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2.5 text-xs text-[#991b1b]">
            {actionError}
          </div>
        )}
      </section>

      {/* Navigation Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            ["items", `Letters & Instructions (${vault.items.length})`],
            ["trustees", `Trustees (${vault.trustees.length})`],
            ["kit", "Offline Recovery Kit"],
            ["audit", `Audit Log (${vault.switch_events.length})`],
            ...(vault.demo_mode_enabled ? ([["outbox", "Email Outbox"]] as const) : []),
            ["inspector", "ZK DB Inspector"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === key
                ? "bg-[#6d1f32] text-[#fbf5eb] border border-[#c59b57] shadow-xs"
                : "bg-[#fbf5eb] text-[#6d4f54] border border-[#c59b57]/55 hover:text-[#6d1f32]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Encrypted Letters & Instructions */}
      {activeTab === "items" && (
        <section className="space-y-4">
          {!dek ? (
            <form
              onSubmit={handleUnlock}
              className="gbh-surface rounded-3xl p-6 space-y-4 max-w-lg"
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-[#f4e0de] border border-[#c59b57] flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4 text-[#6d1f32]" />
                </div>
                <div>
                  <h2 className="font-serif-display text-2xl font-bold text-[#6d1f32]">
                    Unlock Vault in Browser Memory
                  </h2>
                  <p className="text-xs text-[#5e4246] mt-1">
                    Your vault items are encrypted client-side. Enter your vault passphrase to unwrap the DEK locally in RAM.
                  </p>
                </div>
              </div>

              <div>
                <input
                  type="password"
                  required
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Enter your vault passphrase"
                  className="w-full rounded-xl border border-[#c59b57]/75 bg-[#fffdf9] px-3.5 py-2.5 text-sm text-[#281b1e]"
                />
              </div>

              {unlockError && (
                <div className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2 text-xs text-[#991b1b]">
                  {unlockError}
                </div>
              )}

              <button
                type="submit"
                disabled={unlocking}
                className="gbh-cta-pill inline-flex items-center gap-2 px-5 py-2.5 rounded-full font-futura text-xs uppercase tracking-[0.14em] font-semibold disabled:opacity-60 cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                {unlocking ? "Deriving Argon2id Key..." : "Unlock Letters"}
              </button>
            </form>
          ) : (
            <>
              {!isLockedOut && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[#6d1f32] font-medium flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#8c6b3b]" />
                    Vault unlocked in browser RAM only. Refreshing clears the key.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openNewItem("letter")}
                      className="gbh-cta-pill inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-futura text-xs uppercase tracking-[0.12em] font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Letter
                    </button>
                    <button
                      type="button"
                      onClick={() => openNewItem("instruction")}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#c59b57] bg-[#fbf5eb] text-[#6d1f32] text-xs font-semibold hover:bg-[#f4e0de] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Instruction
                    </button>
                  </div>
                </div>
              )}

              {showComposer && (
                <form
                  onSubmit={handleSaveItem}
                  className="gbh-surface rounded-3xl p-5 sm:p-6 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-serif-display text-2xl font-bold text-[#6d1f32]">
                      {editingItemId ? "Edit" : "New"}{" "}
                      {itemType === "letter" ? "Final Letter" : "Practical Instruction"}
                    </h3>
                    <select
                      value={itemType}
                      onChange={(e) => setItemType(e.target.value as ItemType)}
                      className="rounded-xl border border-[#c59b57]/75 bg-[#fffdf9] px-3 py-1.5 text-xs text-[#281b1e]"
                    >
                      <option value="letter">Letter</option>
                      <option value="instruction">Instruction</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#6d1f32] mb-1">
                        Title
                      </label>
                      <input
                        type="text"
                        required
                        value={itemTitle}
                        onChange={(e) => setItemTitle(e.target.value)}
                        placeholder={
                          itemType === "letter"
                            ? "To Maya — Read on a quiet morning"
                            : "Password manager & domain renewal notes"
                        }
                        className="w-full rounded-xl border border-[#c59b57]/75 bg-[#fffdf9] px-3 py-2 text-sm text-[#281b1e]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6d1f32] mb-1">
                        Recipient / Context (optional)
                      </label>
                      <input
                        type="text"
                        value={itemRecipient}
                        onChange={(e) => setItemRecipient(e.target.value)}
                        placeholder="e.g. For family / executor"
                        className="w-full rounded-xl border border-[#c59b57]/75 bg-[#fffdf9] px-3 py-2 text-sm text-[#281b1e]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#6d1f32] mb-1">
                      Message Body (plain text, encrypted locally via AES-256-GCM)
                    </label>
                    <textarea
                      required
                      rows={6}
                      value={itemBody}
                      onChange={(e) => setItemBody(e.target.value)}
                      placeholder="Write freely. The server will only receive ciphertext and a fresh 96-bit IV."
                      className="w-full rounded-xl border border-[#c59b57]/75 bg-[#fffdf9] px-3.5 py-2.5 text-sm text-[#281b1e] leading-relaxed"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowComposer(false)}
                      className="px-4 py-2 rounded-full border border-[#c59b57] bg-[#fffdf9] text-xs font-semibold text-[#6d1f32] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingItem}
                      className="gbh-cta-pill px-5 py-2 rounded-full font-futura text-xs uppercase tracking-[0.12em] font-semibold disabled:opacity-60 cursor-pointer"
                    >
                      {savingItem ? "Encrypting & Saving..." : "Encrypt & Save"}
                    </button>
                  </div>
                </form>
              )}

              {rows.length === 0 ? (
                <div className="gbh-surface rounded-3xl p-8 text-center space-y-2">
                  <FileText className="w-6 h-6 text-[#8c6b3b] mx-auto" />
                  <p className="text-sm font-medium text-[#6d1f32]">No encrypted items yet</p>
                  <p className="text-xs text-[#6d4f54]">
                    Add a personal letter or practical instruction above.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {rows.map(({ item, plaintext, error }) => (
                    <article
                      key={item.id}
                      className="gbh-surface rounded-2xl p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#f4e0de] border border-[#c59b57]/60 text-[10px] uppercase tracking-wider font-bold text-[#6d1f32]">
                            {item.item_type}
                          </span>
                          <h3 className="font-serif-display text-2xl font-bold text-[#6d1f32] mt-1">
                            {plaintext ? plaintext.title : "[Encrypted item]"}
                          </h3>
                          {plaintext?.recipient && (
                            <p className="text-xs text-[#6d4f54]">For: {plaintext.recipient}</p>
                          )}
                        </div>
                        {!isLockedOut && plaintext && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditItem({ item, plaintext })}
                              className="px-3 py-1 rounded-full border border-[#c59b57] bg-[#fffdf9] text-xs font-semibold text-[#6d1f32] hover:bg-[#f4e0de] cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item.id)}
                              className="p-1.5 rounded-full border border-[#fecaca] bg-[#fffdf9] text-[#991b1b] hover:bg-[#fef2f2] cursor-pointer"
                              aria-label="Delete item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {error ? (
                        <p className="text-xs text-[#991b1b]">{error}</p>
                      ) : (
                        plaintext && (
                          <p className="text-sm text-[#281b1e] whitespace-pre-wrap leading-relaxed bg-[#fffdf9] rounded-xl p-4 border border-[#c59b57]/45">
                            {plaintext.body}
                          </p>
                        )
                      )}
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Tab 2: Trustees */}
      {activeTab === "trustees" && (
        <section className="gbh-surface rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#8c6b3b]" />
            <h2 className="font-serif-display text-2xl font-bold text-[#6d1f32]">
              Trusted Circle ({vault.threshold_m} of {vault.total_shares_n} required)
            </h2>
          </div>
          <p className="text-xs text-[#5e4246]">
            Unlock links remain blocked with HTTP 403 until your switch reaches TRIGGERED status. Never send a trustee&apos;s Shamir recovery key in the same channel as their unlock link.
          </p>

          <div className="space-y-3">
            {vault.trustees.map((t) => {
              const unlockUrl = `${window.location.origin}/unlock/${t.unlock_token}`;
              return (
                <div
                  key={t.id}
                  className="rounded-2xl border border-[#c59b57]/55 bg-[#fffdf9] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono-code px-2.5 py-0.5 rounded-full bg-[#f4e0de] text-[#6d1f32] font-semibold">
                        Share #{t.share_index}
                      </span>
                      <span className="text-sm font-semibold text-[#281b1e]">{t.name}</span>
                    </div>
                    <p className="text-xs text-[#6d4f54]">{t.email}</p>
                    <p className="text-[11px] font-mono-code text-[#5e4246] break-all">
                      {unlockUrl}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(unlockUrl);
                        setCopiedTrusteeId(t.id);
                        setTimeout(() => setCopiedTrusteeId(null), 1800);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#c59b57] bg-[#fbf5eb] text-xs font-semibold text-[#6d1f32] cursor-pointer"
                    >
                      {copiedTrusteeId === t.id ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedTrusteeId === t.id ? "Copied" : "Copy link"}
                    </button>
                    <a
                      href={`/unlock/${t.unlock_token}`}
                      target="_blank"
                      rel="noreferrer"
                      className="gbh-cta-pill inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-semibold"
                    >
                      Open Portal <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Tab 3: Owner-Held Offline Recovery Kit */}
      {activeTab === "kit" && (
        <section className="gbh-surface rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-serif-display text-2xl font-bold text-[#6d1f32]">
                Owner-Held Offline Recovery Kit (recovery-kit.html)
              </h2>
              <p className="text-xs text-[#5e4246] mt-1">
                A self-contained HTML file holding your encrypted Epoch {vault.share_epoch} snapshot plus an inline AES-256-GCM &amp; GF(256) Shamir decryptor that works offline decades later.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadRecoveryKit}
              disabled={downloadingKit}
              className="gbh-cta-pill inline-flex items-center gap-2 px-5 py-2.5 rounded-full font-futura text-xs uppercase tracking-[0.12em] font-semibold disabled:opacity-60 shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {downloadingKit ? "Building Kit..." : "Download recovery-kit.html"}
            </button>
          </div>

          <div className="rounded-2xl border border-[#fecaca] bg-[#fef2f2] p-4 flex items-start gap-2.5 text-xs text-[#7f1d1d]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Owner-Held Only — Never distribute early to trustees:</strong>
              <p className="mt-0.5">
                Keep this file in your own physical/offline storage or with a neutral estate custodian. If {vault.threshold_m} colluding trustees hold both this encrypted snapshot and their {vault.threshold_m} Shamir shares early, they can decrypt without waiting for the server check-in gate.
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-[#fffdf9] border border-[#c59b57]/60 p-4 text-xs space-y-1.5">
            <span className="text-[#6d4f54] font-medium block">
              Published Kit Template SHA-256 (verified in repo):
            </span>
            <code className="font-mono-code text-[11px] text-[#6d1f32] break-all block">
              {PUBLISHED_RECOVERY_KIT_TEMPLATE_SHA256}
            </code>
          </div>
        </section>
      )}

      {/* Tab 4: Audit Hash Chain */}
      {activeTab === "audit" && (
        <AuditLogPanel
          events={vault.switch_events}
          headHash={vault.head_hash}
          verifyResult={auditResult}
          verifying={verifyingAudit}
          onVerify={handleVerifyAudit}
        />
      )}

      {/* Tab 5: Demo Email Outbox */}
      {activeTab === "outbox" && vault.demo_mode_enabled && <EmailOutboxPanel />}

      {/* Tab 6: ZK DB Inspector */}
      {activeTab === "inspector" && <VaultInspector vault={vault} />}

      {showRotateModal && dek && (
        <Suspense fallback={null}>
          <RotateKeysModal
            vault={vault}
            currentDek={dek}
            onClose={() => setShowRotateModal(false)}
            onRotated={(updatedVault, newDek) => {
              onDekUnlocked(newDek);
              onVaultUpdated(updatedVault);
              setShowRotateModal(false);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
