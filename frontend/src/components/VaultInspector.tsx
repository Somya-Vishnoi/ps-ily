import { Database } from "lucide-react";
import type { Vault } from "../types";

interface VaultInspectorProps {
  vault: Vault;
}

export function VaultInspector({ vault }: VaultInspectorProps) {
  const serverRecordPreview = {
    vault_id: vault.id,
    status: vault.status,
    threshold: `${vault.threshold_m}-of-${vault.total_shares_n} (epoch ${vault.share_epoch})`,
    wrapped_dek: vault.wrapped_dek,
    dek_salt: vault.dek_salt,
    argon2_params: vault.argon2_params,
    shamir_shares_on_server: "NONE (0 shares stored)",
    plaintext_items_on_server: "NONE",
    encrypted_items: vault.items.map((item) => ({
      id: item.id,
      item_type: item.item_type,
      encrypted_title: item.encrypted_title,
      iv: item.iv,
      encrypted_payload: item.encrypted_payload,
      content_sha256: item.content_sha256,
    })),
  };

  return (
    <div className="gbh-surface rounded-2xl p-5 sm:p-6 space-y-3">
      <div>
        <h3 className="font-serif-display text-2xl font-bold text-[#6d1f32] flex items-center gap-2">
          <Database className="w-4 h-4 text-[#8c6b3b]" />
          Zero-Knowledge Server DB Inspector
        </h3>
        <p className="text-xs text-[#5e4246] mt-1">
          Exact ciphertext stored in PostgreSQL. Notice that no Shamir shares, raw DEK, passphrase, or plaintext exist on the server.
        </p>
      </div>

      <pre className="font-mono-code text-[11px] leading-relaxed bg-[#2b1a1f] text-[#f6e0b5] border border-[#c59b57]/60 rounded-xl p-4 overflow-x-auto max-h-96">
        {JSON.stringify(serverRecordPreview, null, 2)}
      </pre>
    </div>
  );
}
