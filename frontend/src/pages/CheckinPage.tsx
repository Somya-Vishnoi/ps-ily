import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import { api, ApiError } from "../api/client";
import type { CheckinConfirmResult, CheckinStatus } from "../types";

export function CheckinPage() {
  const [searchParams] = useSearchParams();
  const { token: paramToken } = useParams<{ token?: string }>();
  const token = searchParams.get("t") ?? paramToken ?? "";

  const [status, setStatus] = useState<CheckinStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmed, setConfirmed] = useState<CheckinConfirmResult | null>(null);

  useEffect(() => {
    if (!token) {
      setError("Missing check-in token in URL.");
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getCheckinStatus(token)
      .then((res) => {
        if (!cancelled) setStatus(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : "Unable to load check-in status");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleConfirm = async () => {
    setConfirming(true);
    setError(null);
    try {
      const result = await api.confirmCheckin(token);
      setConfirmed(result);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Confirmation failed");
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto py-8">
      <div className="rounded-2xl border border-[#e6e1d6] bg-white p-6 sm:p-8 shadow-xs space-y-6">
        {loading ? (
          <p className="text-sm text-[#6b726d]">Checking vault status (read-only)...</p>
        ) : confirmed ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-[#1f4d3f] shrink-0 mt-0.5" />
              <div>
                <h1 className="font-serif-display text-3xl text-[#1f4d3f]">
                  Check-in Confirmed
                </h1>
                <p className="text-sm text-[#4a524d] mt-1">
                  Your switch has been reset to <strong>{confirmed.status}</strong>, and this single-use check-in link has been rotated.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#faf8f4] border border-[#ede8de] p-4 text-xs space-y-2">
              <div>
                <span className="text-[#6b726d] block">Next Check-in Due</span>
                <strong className="text-[#1f2421]">
                  {new Date(confirmed.next_checkin_due_at).toLocaleString()}
                </strong>
              </div>
              <div>
                <span className="text-[#6b726d] block">Updated Audit Head Hash</span>
                <span className="font-mono-code text-[11px] text-[#1f2421] break-all">
                  {confirmed.head_event_hash}
                </span>
              </div>
            </div>

            <Link
              to="/"
              className="inline-flex items-center px-4 py-2 rounded-lg bg-[#2f5d50] text-white text-xs font-semibold hover:bg-[#254b40]"
            >
              Return to Dashboard
            </Link>
          </div>
        ) : error ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2.5 text-[#991b1b]">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <h1 className="font-serif-display text-2xl">Check-in Link Unavailable</h1>
                <p className="text-sm mt-1">{error}</p>
              </div>
            </div>
            <Link to="/" className="text-xs font-semibold text-[#2f5d50] hover:underline block">
              Go to Home
            </Link>
          </div>
        ) : status ? (
          <div className="space-y-5">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2f5d50]">
                <Clock className="w-4 h-4" /> Dead-Man&apos;s Switch Check-in
              </div>
              <h1 className="font-serif-display text-3xl text-[#1f2421]">
                {status.vault_title}
              </h1>
            </div>

            <div className="rounded-xl bg-[#edf6f2] border border-[#b7dccb] p-3.5 text-xs text-[#1f4d3f] flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Bot-scanner safe:</strong> Simply opening this page did not reset your timer. Click the confirmation button below to confirm you are active.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#faf8f4] border border-[#ede8de] p-3.5">
                <span className="text-[#6b726d] block">Current Status</span>
                <strong className="text-[#1f2421] mt-0.5 block">{status.status}</strong>
              </div>
              <div className="rounded-xl bg-[#faf8f4] border border-[#ede8de] p-3.5">
                <span className="text-[#6b726d] block">Next Check-in Due</span>
                <strong className="text-[#1f2421] mt-0.5 block">
                  {new Date(status.next_checkin_due_at).toLocaleString()}
                </strong>
              </div>
            </div>

            {status.can_confirm ? (
              <button
                type="button"
                onClick={handleConfirm}
                disabled={confirming}
                className="w-full py-3 px-4 rounded-xl bg-[#2f5d50] text-white text-sm font-semibold hover:bg-[#254b40] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {confirming ? "Confirming..." : "Confirm I'm Alive"}
              </button>
            ) : (
              <div className="rounded-xl bg-[#fef2f2] border border-[#fecaca] p-4 text-xs text-[#991b1b]">
                This vault has already reached <strong>{status.status}</strong> and can no longer be reset via check-in.
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
