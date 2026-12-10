import { useState, type FormEvent } from "react";
import { ArrowRight, Check, KeyRound, Lock, ShieldCheck, Sparkles, Unlock } from "lucide-react";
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

  // Interactive Motion Showcase state
  const [envelopeOpen, setEnvelopeOpen] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<number[]>([1, 3]);
  const [checkinSim, setCheckinSim] = useState<"idle" | "scanner_get" | "confirmed">("idle");

  const toggleKey = (idx: number) => {
    setSelectedKeys((prev) =>
      prev.includes(idx) ? prev.filter((k) => k !== idx) : [...prev, idx],
    );
  };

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
    <div className="space-y-16 pb-12">
      {/* Compact MotionSites-Scale Grand Budapest Hero */}
      <section className="animate-curtain pt-6 sm:pt-10 text-center flex flex-col items-center">
        <div className="gbh-gradient-pill inline-flex items-center gap-2 px-4 py-1.5 mb-5 bg-[#fbf5eb]">
          <KeyRound className="w-3 h-3 text-[#6d1f32]" />
          <span className="gbh-gradient-text font-futura text-[10px] font-bold uppercase tracking-[0.24em] leading-none">
            Society of the Crossed Keys · Est. 2026
          </span>
        </div>

        <h1 className="font-futura text-[44px] sm:text-[62px] md:text-[72px] font-extrabold uppercase tracking-[-0.03em] leading-[0.88] text-[#6d1f32] max-w-4xl">
          KEEP <em className="font-serif-display italic font-bold lowercase text-[1.08em]">your</em> LETTERS
          <span className="block relative mt-1.5">
            <span className="gbh-gradient-text relative z-10">SEALED FOR LATER.</span>
            <span
              aria-hidden="true"
              className="gbh-gradient-text absolute inset-0 blur-[12px] opacity-35 pointer-events-none select-none"
            >
              SEALED FOR LATER.
            </span>
          </span>
        </h1>

        <p className="mt-5 max-w-lg font-handwritten text-2xl sm:text-3xl text-[#6d4f54] leading-snug">
          Write keepsake notes &amp; final letters sealed in your browser—opened by your trusted circle only when it&apos;s time.
        </p>

        <div className="mt-7 flex items-center justify-center gap-3">
          <a
            href="#auth-ledger"
            className="gbh-cta-pill h-14 px-9 rounded-full inline-flex items-center gap-2.5 font-futura text-sm uppercase tracking-[0.16em] font-semibold"
          >
            Start Your Vault <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </section>

      {/* Borderless 3-Column Interactive Motion Showcase */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Card 1: True 3D Wax-Sealed Mendl's Keepsake Envelope */}
        <div className="flex flex-col">
          <div
            role="button"
            tabIndex={0}
            onClick={() => setEnvelopeOpen((v) => !v)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setEnvelopeOpen((v) => !v);
              }
            }}
            data-open={envelopeOpen}
            className="gbh-envelope-stage gbh-surface rounded-2xl h-72 p-5 pt-11 relative overflow-hidden flex flex-col items-center justify-end cursor-pointer select-none"
          >
            <div className="absolute top-3 left-4 font-futura text-[10px] uppercase tracking-[0.16em] text-[#5e4246] font-semibold">
              {envelopeOpen ? "Letter Unsealed" : "Keepsake Preview"}
            </div>
            <div className="absolute top-3 right-3 z-40 px-2.5 py-1 rounded-full bg-[#6d1f32] text-[10px] font-futura uppercase tracking-[0.14em] text-[#fbf5eb] font-semibold">
              {envelopeOpen ? "Tap to seal" : "Tap to unseal"}
            </div>

            <div className="gbh-letter-sheet relative w-full max-w-[260px] rounded-lg border border-[#c59b57]/80 bg-[#fffdf9] px-4 py-3 shadow-lg text-center">
              <span className="inline-flex items-center gap-1 font-futura text-[9px] uppercase tracking-[0.2em] text-[#8c6b3b] font-bold">
                <Sparkles className="w-2.5 h-2.5" /> P.S. I Love You
              </span>
              <p className="font-handwritten text-lg text-[#6d1f32] mt-0.5 leading-snug">
                &ldquo;The spare key is behind the red atlas—and I love you more than words.&rdquo;
              </p>
            </div>

            {/* Envelope Pocket + Diagonal SVG Fold */}
            <div className="relative z-20 -mt-5 w-full max-w-[285px] h-28 border border-[#c59b57] bg-[#eed7d4] shadow-md overflow-hidden">
              <svg
                aria-hidden="true"
                viewBox="0 0 400 140"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full"
              >
                <polygon points="0,0 200,82 0,140" fill="#f5e3e0" stroke="#c59b57" strokeWidth="1.2" />
                <polygon points="400,0 200,82 400,140" fill="#f5e3e0" stroke="#c59b57" strokeWidth="1.2" />
                <polygon points="0,140 200,66 400,140" fill="#fbf5eb" stroke="#c59b57" strokeWidth="1.4" />
              </svg>
              <div className="relative z-10 h-full flex items-end justify-center pb-2.5">
                <span className="font-futura text-[9px] uppercase tracking-[0.22em] text-[#6d1f32] font-semibold bg-[#fbf5eb]/95 px-2.5 py-0.5 border border-[#c59b57]/60">
                  AES-256-GCM Sealed
                </span>
              </div>
            </div>

            {/* 3D Top Flap */}
            <div
              aria-hidden="true"
              className="gbh-flap absolute inset-x-0 bottom-[5.35rem] mx-auto max-w-[285px] h-14 pointer-events-none"
            >
              <svg viewBox="0 0 400 100" preserveAspectRatio="none" className="w-full h-full drop-shadow-sm">
                <polygon points="0,0 400,0 200,98" fill="#e9c8c4" stroke="#c59b57" strokeWidth="2" />
              </svg>
            </div>

            {/* Pulsing Burgundy Wax Seal */}
            <div
              aria-hidden="true"
              className="gbh-wax-seal animate-seal-pulse absolute left-1/2 bottom-[4.35rem] -translate-x-1/2 z-40 w-11 h-11 rounded-full bg-[#6d1f32] border-2 border-[#c59b57] text-[#f6e0b5] flex items-center justify-center"
            >
              <span className="font-serif-display italic text-lg font-bold">ily</span>
            </div>
          </div>

          <div className="pt-3 px-1 flex items-baseline justify-between">
            <div>
              <span className="font-serif-display text-xl font-bold text-[#6d1f32]">
                Keepsake Envelope
              </span>
              <span className="font-futura text-[11px] uppercase tracking-[0.14em] text-[#8c6b3b] ml-2">
                Browser-sealed
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Interactive 2-of-3 Crossed Keys Split */}
        <div className="flex flex-col">
          <div className="gbh-surface rounded-2xl h-72 p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="font-futura text-[10px] uppercase tracking-[0.16em] text-[#7c5c50] font-semibold">
                Tap any 2 keys
              </span>
              <span
                className={`px-2.5 py-1 rounded-full text-[10px] font-futura uppercase tracking-[0.14em] font-semibold tabular-nums inline-flex items-center gap-1 transition-colors ${
                  selectedKeys.length >= 2
                    ? "bg-[#6d1f32] text-[#fbf5eb] border border-[#c59b57]"
                    : "bg-[#f4e0de] text-[#6d1f32]/80 border border-[#c59b57]/60"
                }`}
              >
                {selectedKeys.length >= 2 ? (
                  <>
                    <Unlock className="w-3 h-3" /> Unlocked ({selectedKeys.length}/2)
                  </>
                ) : (
                  <>
                    <Lock className="w-3 h-3" /> Sealed ({selectedKeys.length}/2)
                  </>
                )}
              </span>
            </div>

            <div className="space-y-2 my-auto">
              {[1, 2, 3].map((idx) => {
                const active = selectedKeys.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => toggleKey(idx)}
                    className={`w-full px-3.5 py-2.5 rounded-xl flex items-center justify-between text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? "bg-[#6d1f32] text-[#fbf5eb] border border-[#c59b57] shadow-sm"
                        : "bg-white/80 border border-[#c59b57]/45 text-[#6d4f54] hover:border-[#6d1f32]/50"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <KeyRound className={`w-3.5 h-3.5 ${active ? "text-[#e7c88a]" : "text-[#8c6b3b]"}`} />
                      Trustee Key #{idx}
                    </span>
                    <span className="font-mono-code text-[10px]">
                      {active ? "HELD" : "IDLE"}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-[#7c5c50] text-center">
              Fewer than M keys reveal zero bits
            </p>
          </div>

          <div className="pt-3 px-1 flex items-baseline justify-between">
            <div>
              <span className="font-serif-display text-xl font-bold text-[#6d1f32]">
                Crossed Keys Circle
              </span>
              <span className="font-futura text-[11px] uppercase tracking-[0.14em] text-[#8c6b3b] ml-2">
                GF(256) Shamir
              </span>
            </div>
          </div>
        </div>

        {/* Card 3: Interactive Scanner-Safe Check-in */}
        <div className="flex flex-col">
          <div className="gbh-surface rounded-2xl h-72 p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="font-futura text-[10px] uppercase tracking-[0.16em] text-[#7c5c50] font-semibold">
                Test check-in
              </span>
              <span className="px-2.5 py-1 rounded-full bg-[#f4e0de] border border-[#c59b57]/70 text-[10px] font-mono-code text-[#6d1f32] font-semibold">
                {checkinSim === "confirmed"
                  ? "TOKEN ROTATED"
                  : checkinSim === "scanner_get"
                    ? "GET · 0 WRITES"
                    : "ACTIVE"}
              </span>
            </div>

            <div className="rounded-xl bg-[#fffdf9] border border-[#c59b57]/60 p-3.5 font-mono-code text-[11px] space-y-1.5">
              <div className="text-[#6d4f54]">
                {checkinSim === "scanner_get"
                  ? "GET /api/checkin/t_8a9f → 200 (safe)"
                  : checkinSim === "confirmed"
                    ? "POST /api/checkin/confirm → RESET"
                    : "Next due: 14 days · Grace: 5 days"}
              </div>
              <div className="text-[#6d1f32] font-medium truncate">
                {checkinSim === "confirmed"
                  ? "head: sha256:9f84c1e0b7a2...anchored"
                  : "chain: sha256:4b12a8c9d031...verified"}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCheckinSim("scanner_get")}
                className="py-2 px-3 rounded-full border border-[#c59b57] bg-white/80 text-[11px] font-futura uppercase tracking-[0.12em] font-semibold text-[#6d1f32] hover:bg-[#f4e0de] cursor-pointer"
              >
                Scanner GET
              </button>
              <button
                type="button"
                onClick={() => setCheckinSim("confirmed")}
                className="gbh-cta-pill py-2 px-3 rounded-full text-[11px] font-futura uppercase tracking-[0.12em] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Check className="w-3 h-3" /> Confirm
              </button>
            </div>
          </div>

          <div className="pt-3 px-1 flex items-baseline justify-between">
            <div>
              <span className="font-serif-display text-xl font-bold text-[#6d1f32]">
                Concierge Dispatch
              </span>
              <span className="font-futura text-[11px] uppercase tracking-[0.14em] text-[#8c6b3b] ml-2">
                SHA-256 Chain
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Symmetrical Grand Budapest Guest Ledger (Auth Form) */}
      <section id="auth-ledger" className="max-w-lg mx-auto">
        <div className="gbh-surface rounded-3xl p-2 shadow-xl shadow-[#6d1f32]/10">
          <div className="rounded-2xl border border-[#6d1f32]/20 px-6 sm:px-8 py-7 space-y-5">
            <div className="text-center space-y-1">
              <span className="font-futura text-[10px] uppercase tracking-[0.26em] text-[#8c6b3b] font-semibold block">
                Guest Registry
              </span>
              <h2 className="font-serif-display text-3xl font-bold text-[#6d1f32]">
                Sign the Concierge Ledger
              </h2>
            </div>

            <div className="relative grid grid-cols-2 rounded-full border border-[#c59b57]/80 bg-[#f4e0de] p-1">
              <div
                aria-hidden="true"
                className={`absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-[#6d1f32] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  mode === "login" ? "translate-x-full" : "translate-x-0"
                }`}
              />
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError(null);
                }}
                className={`relative z-10 py-2 font-futura text-[11px] uppercase tracking-[0.16em] font-semibold transition-colors duration-300 cursor-pointer ${
                  mode === "signup"
                    ? "text-[#fbf5eb]"
                    : "text-[#6d1f32]/80 hover:text-[#6d1f32]"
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
                className={`relative z-10 py-2 font-futura text-[11px] uppercase tracking-[0.16em] font-semibold transition-colors duration-300 cursor-pointer ${
                  mode === "login"
                    ? "text-[#fbf5eb]"
                    : "text-[#6d1f32]/80 hover:text-[#6d1f32]"
                }`}
              >
                Sign In
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "signup" && (
                <div className="animate-fade-up">
                  <label className="block font-futura text-[11px] uppercase tracking-[0.14em] font-semibold text-[#6d1f32] mb-1">
                    Your Name
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Maya Lin"
                    className="w-full rounded-xl border border-[#c59b57]/75 bg-white px-3.5 py-2.5 text-sm text-[#281b1e] focus:outline-none focus:ring-2 focus:ring-[#6d1f32]/20 focus:border-[#6d1f32]"
                  />
                </div>
              )}

              <div>
                <label className="block font-futura text-[11px] uppercase tracking-[0.14em] font-semibold text-[#6d1f32] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="maya@example.com"
                  className="w-full rounded-xl border border-[#c59b57]/75 bg-white px-3.5 py-2.5 text-sm text-[#281b1e] focus:outline-none focus:ring-2 focus:ring-[#6d1f32]/20 focus:border-[#6d1f32]"
                />
              </div>

              <div>
                <label className="block font-futura text-[11px] uppercase tracking-[0.14em] font-semibold text-[#6d1f32] mb-1">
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
                  className="w-full rounded-xl border border-[#c59b57]/75 bg-white px-3.5 py-2.5 text-sm text-[#281b1e] focus:outline-none focus:ring-2 focus:ring-[#6d1f32]/20 focus:border-[#6d1f32]"
                />
              </div>

              {error && (
                <div className="rounded-xl border border-[#991b1b]/30 bg-[#fef2f2] px-3.5 py-2.5 text-xs text-[#991b1b]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="gbh-cta-pill w-full h-12 px-5 rounded-full font-futura text-xs uppercase tracking-[0.18em] font-semibold disabled:opacity-60 cursor-pointer"
              >
                {submitting
                  ? "Please wait..."
                  : mode === "signup"
                    ? "Create Account & Set Up Vault"
                    : "Sign In"}
              </button>
            </form>

            <div className="pt-2 border-t border-[#c59b57]/35 flex items-start gap-2 text-[11px] text-[#6d4f54]">
              <ShieldCheck className="w-4 h-4 text-[#6d1f32] shrink-0 mt-0.5" />
              <span>
                The server stores zero keys and zero plaintext; trust shifts to the open-source client code it serves. Not a legal will / not legally binding.
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
