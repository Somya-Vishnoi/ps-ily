import { useCallback, useEffect, useState } from "react";
import { Mail, RefreshCw } from "lucide-react";
import { api } from "../api/client";
import type { OutboxEmail } from "../types";

export function EmailOutboxPanel() {
  const [emails, setEmails] = useState<OutboxEmail[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.getOutbox();
      setEmails([...list].reverse());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="rounded-xl border border-[#e6e1d6] bg-white p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#1f2421] flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#2f5d50]" />
            Email &amp; Audit Head-Hash Anchor Log (Demo Outbox)
          </h3>
          <p className="text-xs text-[#6b726d] mt-1">
            When <span className="font-mono-code">RESEND_API_KEY</span> is unset, outbound Resend payloads (including external SHA-256 <span className="font-mono-code">head_hash</span> anchors) are captured here.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d9d2c5] text-xs font-medium text-[#4a524d] hover:bg-[#f5f2eb] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {emails.length === 0 ? (
        <p className="text-xs text-[#6b726d] py-4">No emails captured yet.</p>
      ) : (
        <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
          {emails.map((email) => (
            <div
              key={email.id}
              className="rounded-xl border border-[#ede8de] bg-[#fcfbf8] p-4 space-y-2 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#1f2421]">{email.subject}</span>
                <span className="px-2 py-0.5 rounded bg-[#edf6f2] text-[#1f4d3f] font-mono-code text-[11px]">
                  {email.kind} · {email.status}
                </span>
              </div>
              <div className="text-[#6b726d] flex flex-wrap gap-4">
                <span>To: <strong className="text-[#1f2421]">{email.recipient}</strong></span>
                <span>{new Date(email.sent_at).toLocaleString()}</span>
              </div>
              {email.head_hash && (
                <div className="font-mono-code text-[11px] bg-white border border-[#e6e1d6] rounded px-2.5 py-1.5 break-all">
                  Anchor head_hash: {email.head_hash}
                </div>
              )}
              <pre className="whitespace-pre-wrap font-sans text-xs text-[#353d38] bg-white border border-[#ede8de] rounded-lg p-3">
                {email.text_body}
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
