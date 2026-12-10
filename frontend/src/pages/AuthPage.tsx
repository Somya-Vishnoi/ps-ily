import { useState, type FormEvent } from "react";
import { KeyRound } from "lucide-react";
import { api, ApiError } from "../api/client";
import type { User } from "../types";

interface AuthPageProps {
  onAuthenticated: (user: User) => void;
}

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const [mode, setMode] = useState<"signup" | "login">("signup");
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
    <div className="min-h-[calc(100vh-9.5rem)] flex flex-col items-center justify-center py-6 px-2">
      {/* Symmetrical Grand Budapest Hotel Architectural Frame */}
      <div className="w-full max-w-xl border-2 border-[#c59b57] bg-[#fbf6ee] p-2 shadow-xl shadow-[#6e2334]/10">
        <div className="border border-[#6e2334]/30 px-6 sm:px-10 py-8 sm:py-10 space-y-7 text-center">
          {/* Top Crest & Symmetrical Monogram */}
          <div className="flex flex-col items-center space-y-3">
            <div className="w-11 h-11 rounded-full bg-[#6e2334] border-2 border-[#c59b57] text-[#f5dfba] flex items-center justify-center shadow-sm">
              <KeyRound className="w-4 h-4" />
            </div>
            <p className="text-[10px] uppercase tracking-[0.3em] text-[#8c6b3b] font-semibold">
              Society of the Crossed Keys · Est. 2026
            </p>
            <h1 className="font-serif-display text-4xl sm:text-5xl text-[#6e2334] leading-[1.06]">
              Write letters for the people you love.
            </h1>
            <p className="font-handwritten text-2xl text-[#8c6b3b]">
              sealed with care until the moment they&apos;re meant to be opened
            </p>
            <div className="flex items-center justify-center gap-3 w-full max-w-xs pt-1">
              <span className="h-px flex-1 bg-[#c59b57]/50" />
              <span className="text-[10px] uppercase tracking-[0.25em] text-[#6e2334]">
                Concierge Vault
              </span>
              <span className="h-px flex-1 bg-[#c59b57]/50" />
            </div>
          </div>

          {/* Symmetrical Registration / Check-in Form */}
          <div className="text-left max-w-md mx-auto">
            <div className="flex border border-[#c59b57]/70 bg-[#f3e6e3] p-1 mb-5">
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError(null);
                }}
                className={`flex-1 py-2 text-[11px] uppercase tracking-[0.18em] font-semibold transition-all cursor-pointer ${
                  mode === "signup"
                    ? "bg-[#6e2334] text-[#fbf6ee] shadow-xs"
                    : "text-[#6e2334]/70 hover:text-[#6e2334]"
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
                className={`flex-1 py-2 text-[11px] uppercase tracking-[0.18em] font-semibold transition-all cursor-pointer ${
                  mode === "login"
                    ? "bg-[#6e2334] text-[#fbf6ee] shadow-xs"
                    : "text-[#6e2334]/70 hover:text-[#6e2334]"
                }`}
              >
                Sign In
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === "signup" && (
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] font-semibold text-[#6e2334] mb-1">
                    Your Name
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Maya Lin"
                    className="w-full border border-[#c59b57]/70 bg-white px-3.5 py-2.5 text-sm text-[#2b1e21] focus:outline-none focus:ring-2 focus:ring-[#6e2334]/20 focus:border-[#6e2334]"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] uppercase tracking-[0.14em] font-semibold text-[#6e2334] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="maya@example.com"
                  className="w-full border border-[#c59b57]/70 bg-white px-3.5 py-2.5 text-sm text-[#2b1e21] focus:outline-none focus:ring-2 focus:ring-[#6e2334]/20 focus:border-[#6e2334]"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.14em] font-semibold text-[#6e2334] mb-1">
                  Account Password{" "}
                  {mode === "signup" && (
                    <span className="normal-case tracking-normal font-normal text-[#8c6b3b]">
                      (min 8 chars)
                    </span>
                  )}
                </label>
                <input
                  type="password"
                  required
                  minLength={mode === "signup" ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full border border-[#c59b57]/70 bg-white px-3.5 py-2.5 text-sm text-[#2b1e21] focus:outline-none focus:ring-2 focus:ring-[#6e2334]/20 focus:border-[#6e2334]"
                />
              </div>

              {error && (
                <div className="border border-[#991b1b]/30 bg-[#fef2f2] px-3.5 py-2.5 text-xs text-[#991b1b]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-5 bg-[#6e2334] border border-[#c59b57] text-[#fbf6ee] text-xs uppercase tracking-[0.2em] font-semibold hover:bg-[#581927] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting
                  ? "Please wait..."
                  : mode === "signup"
                    ? "Create Account & Set Up Vault"
                    : "Sign In"}
              </button>
            </form>
          </div>

          <p className="text-[11px] text-[#7c5c50] max-w-sm mx-auto leading-relaxed">
            Encrypted in your browser, shared across your trusted circle, and opened only when it&apos;s time.
          </p>
        </div>
      </div>
    </div>
  );
}
