import { useState, type FormEvent } from "react";
import { KeyRound, Sparkles } from "lucide-react";
import { api, ApiError } from "../api/client";
import type { User } from "../types";

interface AuthPageProps {
  onAuthenticated: (user: User) => void;
}

const MOTES = [
  { top: "14%", left: "10%", delay: "0s", size: "w-1.5 h-1.5" },
  { top: "24%", left: "86%", delay: "1.4s", size: "w-2 h-2" },
  { top: "68%", left: "12%", delay: "2.3s", size: "w-2 h-2" },
  { top: "74%", left: "88%", delay: "0.8s", size: "w-1.5 h-1.5" },
  { top: "45%", left: "6%", delay: "3.1s", size: "w-1 h-1" },
  { top: "48%", left: "93%", delay: "1.9s", size: "w-1.5 h-1.5" },
];

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [envelopeOpen, setEnvelopeOpen] = useState(false);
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
    <div className="relative min-h-[calc(100vh-9.5rem)] flex flex-col items-center justify-center py-8 px-2 overflow-hidden">
      {/* Drifting antique gold-leaf dust motes */}
      {MOTES.map((m, idx) => (
        <span
          key={idx}
          aria-hidden="true"
          style={{ top: m.top, left: m.left, animationDelay: m.delay }}
          className={`pointer-events-none absolute rounded-full bg-[#c59b57]/55 animate-float-mote ${m.size}`}
        />
      ))}

      {/* Symmetrical Grand Budapest Hotel Architectural Frame */}
      <div className="animate-grand-enter relative w-full max-w-xl border-2 border-[#c59b57] bg-[#fbf6ee] p-2 shadow-2xl shadow-[#6e2334]/15">
        {/* Corner brass brackets */}
        <span aria-hidden="true" className="absolute -top-1.5 -left-1.5 w-3 h-3 border-t-2 border-l-2 border-[#6e2334]" />
        <span aria-hidden="true" className="absolute -top-1.5 -right-1.5 w-3 h-3 border-t-2 border-r-2 border-[#6e2334]" />
        <span aria-hidden="true" className="absolute -bottom-1.5 -left-1.5 w-3 h-3 border-b-2 border-l-2 border-[#6e2334]" />
        <span aria-hidden="true" className="absolute -bottom-1.5 -right-1.5 w-3 h-3 border-b-2 border-r-2 border-[#6e2334]" />

        <div className="border border-[#6e2334]/30 px-6 sm:px-10 py-8 sm:py-9 space-y-6 text-center">
          {/* Top Crest & Symmetrical Monogram */}
          <div className="animate-fade-up flex flex-col items-center space-y-2.5">
            <button
              type="button"
              onClick={() => setEnvelopeOpen((v) => !v)}
              title="Click to unseal / seal keepsake preview"
              className="group w-12 h-12 rounded-full bg-[#6e2334] border-2 border-[#c59b57] text-[#f5dfba] flex items-center justify-center animate-seal-pulse transition-transform duration-300 hover:scale-110 cursor-pointer"
            >
              <KeyRound className="w-4 h-4 transition-transform duration-500 group-hover:rotate-45" />
            </button>
            <p className="text-[10px] uppercase tracking-[0.3em] text-[#8c6b3b] font-semibold">
              Society of the Crossed Keys · Est. 2026
            </p>
            <h1 className="font-serif-display text-4xl sm:text-5xl text-[#6e2334] leading-[1.06]">
              Write letters for the people you love.
            </h1>
            <p className="font-handwritten text-2xl text-[#8c6b3b]">
              sealed with care until the moment they&apos;re meant to be opened
            </p>
          </div>

          {/* Interactive 3D Keepsake Envelope Preview */}
          <div
            className="envelope-stage relative mx-auto max-w-md pt-6 pb-1 cursor-pointer select-none"
            data-open={envelopeOpen}
            onClick={() => setEnvelopeOpen((v) => !v)}
          >
            {/* Inner letter that rises cleanly when flap opens */}
            <div className="envelope-letter relative z-10 mx-4 border border-[#c59b57]/70 bg-[#fffdf9] px-5 py-4 shadow-md text-center">
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#8c6b3b] font-semibold">
                {envelopeOpen ? "P.S. I Love You" : "Click Seal to Preview Keepsake"}
              </p>
              <p className="font-handwritten text-xl text-[#6e2334] mt-1">
                {envelopeOpen
                  ? "\u201CThe spare key to the cedar box is behind the books, and I\u2019m so proud of you.\u201D"
                  : "\u201COpen on a quiet Sunday morning\u2026\u201D"}
              </p>
            </div>

            {/* Envelope Front & Animated 3D Flap */}
            <div className="relative z-20 -mt-3 h-14 border border-[#c59b57] bg-gradient-to-b from-[#f3e1de] to-[#ebd2ce] flex items-center justify-center shadow-sm">
              <div
                aria-hidden="true"
                className="envelope-flap absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-[#e8c8c3] to-[#f4e4e1] border-b border-[#c59b57]/70 flex items-end justify-center pb-1"
              >
                <span className="inline-flex items-center gap-1 text-[9px] uppercase tracking-[0.24em] text-[#6e2334] font-semibold">
                  <Sparkles className="w-2.5 h-2.5 text-[#8c6b3b]" />
                  {envelopeOpen ? "Tap to Fold & Seal" : "Tap to Unseal Letter"}
                </span>
              </div>
              <span className="mt-4 text-[10px] uppercase tracking-[0.25em] text-[#6e2334]/80 font-medium">
                2-of-3 Trusted Circle · Browser Sealed
              </span>
            </div>
          </div>

          {/* Symmetrical Registration / Check-in Form with Sliding Velvet Tab */}
          <div className="animate-fade-up text-left max-w-md mx-auto" style={{ animationDelay: "0.12s" }}>
            <div className="relative grid grid-cols-2 border border-[#c59b57]/80 bg-[#f3e6e3] p-1 mb-5">
              {/* Sliding burgundy velvet pill */}
              <div
                aria-hidden="true"
                className={`absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] bg-[#6e2334] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  mode === "login" ? "translate-x-full" : "translate-x-0"
                }`}
              />
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError(null);
                }}
                className={`relative z-10 py-2 text-[11px] uppercase tracking-[0.18em] font-semibold transition-colors duration-300 cursor-pointer ${
                  mode === "signup"
                    ? "text-[#fbf6ee]"
                    : "text-[#6e2334]/80 hover:text-[#6e2334]"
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
                className={`relative z-10 py-2 text-[11px] uppercase tracking-[0.18em] font-semibold transition-colors duration-300 cursor-pointer ${
                  mode === "login"
                    ? "text-[#fbf6ee]"
                    : "text-[#6e2334]/80 hover:text-[#6e2334]"
                }`}
              >
                Sign In
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === "signup" && (
                <div className="animate-fade-up">
                  <label className="block text-[11px] uppercase tracking-[0.14em] font-semibold text-[#6e2334] mb-1">
                    Your Name
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Maya Lin"
                    className="w-full border border-[#c59b57]/70 bg-white px-3.5 py-2.5 text-sm text-[#2b1e21] transition-shadow focus:outline-none focus:ring-2 focus:ring-[#6e2334]/20 focus:border-[#6e2334]"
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
                  className="w-full border border-[#c59b57]/70 bg-white px-3.5 py-2.5 text-sm text-[#2b1e21] transition-shadow focus:outline-none focus:ring-2 focus:ring-[#6e2334]/20 focus:border-[#6e2334]"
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
                  className="w-full border border-[#c59b57]/70 bg-white px-3.5 py-2.5 text-sm text-[#2b1e21] transition-shadow focus:outline-none focus:ring-2 focus:ring-[#6e2334]/20 focus:border-[#6e2334]"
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
                className="btn-gold-sheen w-full py-3 px-5 bg-[#6e2334] border border-[#c59b57] text-[#fbf6ee] text-xs uppercase tracking-[0.2em] font-semibold hover:bg-[#581927] disabled:opacity-60 transition-all duration-200 active:scale-[0.99] cursor-pointer"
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
    </div>
  );
}
