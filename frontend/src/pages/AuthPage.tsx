import { useState, type FormEvent } from "react";
import { KeyRound, ShieldCheck, Timer, Users } from "lucide-react";
import { api, ApiError } from "../api/client";
import type { User } from "../types";

interface AuthPageProps {
  onAuthenticated: (user: User) => void;
}

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const [mode, setMode] = useState<"login" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user =
        mode === "signup"
          ? await api.signup({ email, display_name: displayName, password })
          : await api.login({ email, password });
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start py-4">
      <section className="lg:col-span-7 space-y-6">
        <div className="space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#e9f0ec] text-[#2f5d50] text-xs font-medium">
            Zero-Knowledge Digital Legacy Vault
          </span>
          <h1 className="font-serif-display text-4xl sm:text-5xl text-[#1f2421] leading-tight">
            Leave final letters and instructions that only open when you stop checking in.
          </h1>
          <p className="text-[#4a524d] text-base leading-relaxed max-w-xl">
            Encrypt your words locally in your browser, split recovery authority across trusted people using threshold keys, and gate release behind a tamper-evident check-in timer.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <div className="rounded-xl border border-[#e6e1d6] bg-white p-4 space-y-2">
            <KeyRound className="w-5 h-5 text-[#2f5d50]" />
            <h3 className="text-sm font-semibold">Client-Side Encryption</h3>
            <p className="text-xs text-[#6b726d] leading-relaxed">
              AES-256-GCM envelope encryption with Argon2id key wrapping inside your browser.
            </p>
          </div>
          <div className="rounded-xl border border-[#e6e1d6] bg-white p-4 space-y-2">
            <Users className="w-5 h-5 text-[#2f5d50]" />
            <h3 className="text-sm font-semibold">M-of-N Threshold</h3>
            <p className="text-xs text-[#6b726d] leading-relaxed">
              No single trustee can unlock your vault alone; M trustees must combine shares.
            </p>
          </div>
          <div className="rounded-xl border border-[#e6e1d6] bg-white p-4 space-y-2">
            <Timer className="w-5 h-5 text-[#2f5d50]" />
            <h3 className="text-sm font-semibold">Scanner-Safe Switch</h3>
            <p className="text-xs text-[#6b726d] leading-relaxed">
              Check-ins require an explicit confirmation button and log to a SHA-256 hash chain.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-[#e6e1d6] bg-[#f5f2eb] p-4 flex items-start gap-3 text-xs text-[#4a524d]">
          <ShieldCheck className="w-4 h-4 text-[#2f5d50] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p>
              <strong>Honest security claim:</strong> The server stores zero keys and zero plaintext; trust shifts to the open-source client code it serves.
            </p>
            <p className="text-[#6b726d]">
              Not a legal will / not legally binding.
            </p>
          </div>
        </div>
      </section>

      <section className="lg:col-span-5 rounded-2xl border border-[#e6e1d6] bg-white p-6 shadow-xs">
        <div className="flex rounded-lg bg-[#f3efe7] p-1 mb-6">
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError(null);
            }}
            className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              mode === "signup" ? "bg-white text-[#1f2421] shadow-xs" : "text-[#6b726d]"
            }`}
          >
            Create Account
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              mode === "login" ? "bg-white text-[#1f2421] shadow-xs" : "text-[#6b726d]"
            }`}
          >
            Sign In
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "signup" && (
            <div>
              <label className="block text-xs font-medium text-[#4a524d] mb-1">
                Your Name
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Maya Lin"
                className="w-full rounded-lg border border-[#d9d2c5] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#2f5d50]/30 focus:border-[#2f5d50]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#4a524d] mb-1">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="maya@example.com"
              className="w-full rounded-lg border border-[#d9d2c5] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#2f5d50]/30 focus:border-[#2f5d50]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4a524d] mb-1">
              Account Password {mode === "signup" && <span className="text-[#6b726d]">(min 8 chars)</span>}
            </label>
            <input
              type="password"
              required
              minLength={mode === "signup" ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full rounded-lg border border-[#d9d2c5] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#2f5d50]/30 focus:border-[#2f5d50]"
            />
            {mode === "signup" && (
              <p className="text-[11px] text-[#6b726d] mt-1">
                Used only for logging into the server. Your vault encryption passphrase is set separately in the next step and never leaves your browser.
              </p>
            )}
          </div>

          {error && (
            <div className="rounded-lg bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2.5 text-xs text-[#991b1b]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-[#2f5d50] text-white text-sm font-semibold hover:bg-[#254b40] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting
              ? "Please wait..."
              : mode === "signup"
                ? "Create Account & Set Up Vault"
                : "Sign In"}
          </button>
        </form>
      </section>
    </div>
  );
}
