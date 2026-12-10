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
    <div className="rounded-xl border border-[#e6e1d6] bg-white p-5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#1f2421] flex items-center gap-2">
            <Database className="w-4 h-4 text-[#2f5d50]" />
            Zero-Knowledge Server DB Inspector
          </h3>
          <p className="text-xs text-[#6b726d] mt-1">
            Exact ciphertext stored in PostgreSQL. Notice that no Shamir shares, raw DEK, passphrase, or plaintext exist on the server.
          </p>
        </div>
      </div>

      <pre className="font-mono-code text-[11px] leading-relaxed bg-[#181c1a] text-[#dce5df] rounded-lg p-4 overflow-x-auto max-h-96">
        {JSON.stringify(serverRecordPreview, null, 2)}
      </pre>
    </div>
  );
}
