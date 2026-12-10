import { AlertTriangle, CheckCircle2, Link2, RefreshCw } from "lucide-react";
import type { AuditVerifyResult, SwitchEvent } from "../types";

interface AuditLogPanelProps {
  events: SwitchEvent[];
  headHash: string | null;
  verifyResult: AuditVerifyResult | null;
  verifying: boolean;
  onVerify: () => void;
}

export function AuditLogPanel({
  events,
  headHash,
  verifyResult,
  verifying,
  onVerify,
}: AuditLogPanelProps) {
  return (
    <div className="gbh-surface rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-serif-display text-2xl font-bold text-[#6d1f32] flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#8c6b3b]" />
            Hash-Chained Switch Audit Log
          </h3>
          <p className="text-xs text-[#5e4246] mt-1">
            Each switch state transition links via <span className="font-mono-code">SHA256(prev_hash || vault_id || type || ts || payload)</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={onVerify}
          disabled={verifying}
          className="gbh-cta-pill inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-futura text-xs uppercase tracking-[0.12em] font-semibold disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${verifying ? "animate-spin" : ""}`} />
          {verifying ? "Verifying..." : "Verify Hash Chain"}
        </button>
      </div>

      {headHash && (
        <div className="rounded-xl bg-[#fffdf9] border border-[#c59b57]/60 px-3.5 py-2.5 text-xs">
          <span className="text-[#6d4f54] font-medium mr-2">Current Head Hash:</span>
          <span className="font-mono-code text-[#6d1f32] break-all">{headHash}</span>
        </div>
      )}

      {verifyResult && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs flex items-start gap-2.5 ${
            verifyResult.valid
              ? "bg-[#edf6f2] border-[#86efac] text-[#1f4d3f]"
              : "bg-[#fef2f2] border-[#fecaca] text-[#991b1b]"
          }`}
        >
          {verifyResult.valid ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          )}
          <div>
            <p className="font-semibold">
              {verifyResult.valid
                ? `Hash chain intact across ${verifyResult.event_count} events.`
                : `Tampering detected at event #${verifyResult.broken_at_event_id}!`}
            </p>
            {verifyResult.reason && <p className="mt-0.5">{verifyResult.reason}</p>}
          </div>
        </div>
      )}

      <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
        {[...events].reverse().map((ev) => (
          <div
            key={ev.id}
            className="rounded-xl border border-[#c59b57]/50 bg-[#fffdf9] px-3.5 py-2.5 text-xs space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#6d1f32]">
                #{ev.id} · {ev.event_type}
              </span>
              <span className="text-[#6d4f54]">
                {new Date(ev.created_at).toLocaleString()}
              </span>
            </div>
            <div className="font-mono-code text-[11px] text-[#5e4246] break-all">
              prev: {ev.prev_hash.slice(0, 14)}… → hash: {ev.event_hash.slice(0, 18)}…
            </div>
            <div className="font-mono-code text-[11px] text-[#6d4f54] break-all">
              {ev.payload_json}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
