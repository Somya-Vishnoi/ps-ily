import { useState, type FormEvent } from "react";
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
    <div className="relative -mx-4 sm:-mx-6 -my-8 min-h-[calc(100vh-8.5rem)] overflow-hidden bg-gradient-to-b from-[#dceeff] via-[#eef6fb] to-[#d9ead3] flex flex-col items-center justify-center px-4 py-10">
      {/* Soft sunlit meadow horizon & botanical wildflowers */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 260"
        preserveAspectRatio="none"
        className="pointer-events-none absolute bottom-0 left-0 w-full h-44 sm:h-56 opacity-90"
      >
        <path
          d="M0,180 C260,120 480,220 760,165 C1040,110 1240,195 1440,150 L1440,260 L0,260 Z"
          fill="#c4dfb4"
        />
        <path
          d="M0,210 C320,165 620,240 940,190 C1180,155 1320,215 1440,195 L1440,260 L0,260 Z"
          fill="#b1d49c"
        />
        {/* Wildflower stems & blossoms */}
        <g stroke="#5a8a52" strokeWidth="2.5" fill="none">
          <path d="M120,250 Q125,180 112,135" />
          <path d="M210,255 Q205,195 220,155" />
          <path d="M350,255 Q360,205 345,165" />
          <path d="M1080,255 Q1070,190 1090,145" />
          <path d="M1220,250 Q1230,180 1212,132" />
          <path d="M1330,255 Q1322,200 1338,160" />
        </g>
        <circle cx="112" cy="130" r="10" fill="#e27d60" />
        <circle cx="220" cy="150" r="8" fill="#f6d55c" />
        <circle cx="345" cy="160" r="9" fill="#85a8d0" />
        <circle cx="1090" cy="140" r="9" fill="#e27d60" />
        <circle cx="1212" cy="128" r="11" fill="#85a8d0" />
        <circle cx="1338" cy="155" r="8" fill="#f6d55c" />
      </svg>

      {/* Centered floating story & frosted-glass keepsake card */}
      <div className="relative z-10 w-full max-w-md space-y-6 text-center">
        <div className="space-y-2">
          <p className="font-handwritten text-2xl text-[#3b6354]">
            a quiet place for the letters you&apos;d want them to keep
          </p>
          <h1 className="font-serif-display text-4xl sm:text-5xl text-[#232925] leading-[1.08]">
            Write letters for the people you love.
          </h1>
          <p className="text-sm text-[#4a554f] max-w-sm mx-auto leading-relaxed">
            Sealed in your browser, held by your trusted circle, and opened only when it&apos;s time.
          </p>
        </div>

        <div className="rounded-3xl border border-white/80 bg-white/80 backdrop-blur-md p-6 sm:p-7 shadow-lg shadow-[#2f5d50]/10 text-left">
          <div className="flex rounded-full bg-[#eef2ef] p-1 mb-5">
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-full transition-all cursor-pointer ${
                mode === "signup"
                  ? "bg-white text-[#232925] shadow-xs"
                  : "text-[#5f6b64]"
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
              className={`flex-1 py-2 text-xs font-semibold rounded-full transition-all cursor-pointer ${
                mode === "login"
                  ? "bg-white text-[#232925] shadow-xs"
                  : "text-[#5f6b64]"
              }`}
            >
              Sign In
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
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
                  className="w-full rounded-xl border border-[#dce2dd] bg-white/90 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#2f5d50]/25 focus:border-[#2f5d50]"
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
                className="w-full rounded-xl border border-[#dce2dd] bg-white/90 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#2f5d50]/25 focus:border-[#2f5d50]"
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
                className="w-full rounded-xl border border-[#dce2dd] bg-white/90 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#2f5d50]/25 focus:border-[#2f5d50]"
              />
            </div>

            {error && (
              <div className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2.5 text-xs text-[#991b1b]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-5 rounded-full bg-[#232925] text-white text-sm font-semibold hover:bg-[#353d38] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting
                ? "Please wait..."
                : mode === "signup"
                  ? "Create Account & Set Up Vault"
                  : "Sign In"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
