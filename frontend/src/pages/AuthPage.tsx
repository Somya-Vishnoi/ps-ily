import { useState, type FormEvent } from "react";
import { HeartHandshake, Mail, ShieldCheck, Sprout } from "lucide-react";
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
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#f4e8dc] text-[#9a5530] text-xs font-medium">
            <Mail className="w-3.5 h-3.5" /> Keepsake Letters · Sealed Until It&apos;s Time
          </span>
          <h1 className="font-serif-display text-4xl sm:text-5xl text-[#252a27] leading-[1.1]">
            Write letters for the people you love —{" "}
            <span className="italic text-[#2f5d50]">sealed with care</span> until they&apos;re meant to be opened.
          </h1>
          <p className="text-[#4a524d] text-base leading-relaxed max-w-xl">
            Tuck away personal notes, favorite memories, and gentle reminders. Your trusted circle only unlocks them together if you ever stop checking in.
          </p>
        </div>

        {/* Tactile Sealed Keepsake Envelope Preview */}
        <div className="relative rounded-2xl border border-[#e6dccb] bg-gradient-to-br from-[#fffdf8] via-[#faf5eb] to-[#f3eadb] p-5 sm:p-6 shadow-sm overflow-hidden">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <span className="text-[11px] uppercase tracking-widest text-[#9a5530] font-semibold">
                Sample Keepsake Envelope
              </span>
              <p className="font-serif-display text-2xl italic text-[#252a27]">
                &ldquo;Open on a quiet Sunday morning…&rdquo;
              </p>
              <p className="text-xs text-[#5d6560] max-w-md">
                For Maya &amp; Family · Encrypted in your browser, split across 2-of-3 trusted friends.
              </p>
            </div>
            {/* Wax Seal */}
            <div className="w-12 h-12 rounded-full bg-[#b85d3b] text-[#fff8f0] flex items-center justify-center shadow-md ring-4 ring-[#b85d3b]/15 shrink-0">
              <span className="font-serif-display italic text-base">ily</span>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-[#e8decd] flex flex-wrap items-center gap-4 text-[11px] text-[#6b726d]">
            <span className="inline-flex items-center gap-1">
              <Sprout className="w-3.5 h-3.5 text-[#2f5d50]" /> 1. Write &amp; seal locally
            </span>
            <span className="inline-flex items-center gap-1">
              <HeartHandshake className="w-3.5 h-3.5 text-[#2f5d50]" /> 2. Share keys with your circle
            </span>
            <span className="inline-flex items-center gap-1">
              <Mail className="w-3.5 h-3.5 text-[#c97b4b]" /> 3. Gentle check-ins keep it sealed
            </span>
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
