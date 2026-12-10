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
    <div className="gbh-surface rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-serif-display text-2xl font-bold text-[#6d1f32] flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#8c6b3b]" />
            Email &amp; Audit Head-Hash Anchor Log (Demo Outbox)
          </h3>
          <p className="text-xs text-[#5e4246] mt-1">
            When SMTP/Resend keys are unset locally, outbound payloads (including SHA-256 <span className="font-mono-code">head_hash</span> anchors) are captured here.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#c59b57] bg-[#fffdf9] text-xs font-semibold text-[#6d1f32] hover:bg-[#f4e0de] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {emails.length === 0 ? (
        <p className="text-xs text-[#6d4f54] py-4">No emails captured yet.</p>
      ) : (
        <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
          {emails.map((email) => (
            <div
              key={email.id}
              className="rounded-xl border border-[#c59b57]/55 bg-[#fffdf9] p-4 space-y-2 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#6d1f32]">{email.subject}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#f4e0de] text-[#6d1f32] font-mono-code text-[11px]">
                  {email.kind} · {email.status}
                </span>
              </div>
              <div className="text-[#6d4f54] flex flex-wrap gap-4">
                <span>
                  To: <strong className="text-[#281b1e]">{email.recipient}</strong>
                </span>
                <span>{new Date(email.sent_at).toLocaleString()}</span>
              </div>
              {email.head_hash && (
                <div className="font-mono-code text-[11px] bg-[#fbf5eb] border border-[#c59b57]/55 rounded-lg px-2.5 py-1.5 break-all text-[#6d1f32]">
                  Anchor head_hash: {email.head_hash}
                </div>
              )}
              <pre className="whitespace-pre-wrap font-sans text-xs text-[#281b1e] bg-[#fbf5eb] border border-[#c59b57]/40 rounded-lg p-3">
                {email.text_body}
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
