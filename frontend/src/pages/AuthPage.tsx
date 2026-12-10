import { useState, type FormEvent, type MouseEvent } from "react";
import { ArrowRight, KeyRound, ShieldCheck, Sparkles } from "lucide-react";
import { api, ApiError } from "../api/client";
import { HeroVfxCanvas } from "../components/HeroVfxCanvas";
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

  // Interactive 3D envelope + Canvas VFX burst + cursor parallax tilt
  const [envelopeOpen, setEnvelopeOpen] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [tilt, setTilt] = useState<{ rx: number; ry: number; gx: number; gy: number }>({
    rx: 0,
    ry: 0,
    gx: 50,
    gy: 50,
  });

  const handleEnvelopeMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5; // -0.5..0.5
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: -ny * 14,
      ry: nx * 16,
      gx: (nx + 0.5) * 100,
      gy: (ny + 0.5) * 100,
    });
  };

  const resetEnvelopeTilt = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
  };

  const toggleEnvelope = () => {
    setEnvelopeOpen((prev) => {
      if (!prev) {
        setBurstKey((k) => k + 1);
      }
      return !prev;
    });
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
    <div className="space-y-14 pb-12">
      {/* Full-Viewport Interactive VFX Hero */}
      <section className="animate-curtain relative -mx-4 sm:-mx-6 -mt-8 px-4 sm:px-8 pt-12 pb-16 min-h-[78vh] flex flex-col items-center justify-center overflow-hidden border-b border-[#c59b57]/45 bg-gradient-to-b from-[#fbf5eb] via-[#f7e7e5] to-[#f1d8d6]">
        {/* Real-time 60fps Canvas VFX: light rays, tumbling petals, gold embers & wax-seal burst */}
        <HeroVfxCanvas burstKey={burstKey} />

        {/* Symmetrical Grand Budapest Portico Silhouette */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 420"
          preserveAspectRatio="xMidYMid slice"
          className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.1]"
        >
          <g fill="none" stroke="#6d1f32" strokeWidth="1.5">
            <path d="M120,420 L120,170 A110,110 0 0,1 340,170 L340,420" />
            <path d="M420,420 L420,130 A180,180 0 0,1 780,130 L780,420" />
            <path d="M860,420 L860,170 A110,110 0 0,1 1080,170 L1080,420" />
            <line x1="40" y1="42" x2="1160" y2="42" />
            <line x1="40" y1="52" x2="1160" y2="52" />
          </g>
        </svg>

        <div className="relative z-10 max-w-4xl mx-auto text-center flex flex-col items-center">
          <div className="gbh-gradient-pill inline-flex items-center gap-2 px-4 py-1.5 mb-5 bg-[#fbf5eb]/90 backdrop-blur-xs">
            <KeyRound className="w-3 h-3 text-[#6d1f32]" />
            <span className="gbh-gradient-text font-futura text-[10px] font-bold uppercase tracking-[0.24em] leading-none">
              Society of the Crossed Keys · Est. 2026
            </span>
          </div>

          <h1 className="font-futura text-[44px] sm:text-[64px] md:text-[74px] font-extrabold uppercase tracking-[-0.03em] leading-[0.88] text-[#6d1f32]">
            KEEP <em className="font-serif-display italic font-bold lowercase text-[1.08em]">your</em> LETTERS
            <span className="block relative mt-1.5">
              <span className="gbh-gradient-text relative z-10">SEALED FOR LATER.</span>
              <span
                aria-hidden="true"
                className="gbh-gradient-text absolute inset-0 blur-[14px] opacity-35 pointer-events-none select-none"
              >
                SEALED FOR LATER.
              </span>
            </span>
          </h1>

          <p className="mt-5 max-w-lg font-handwritten text-2xl sm:text-3xl text-[#5e4246] leading-snug">
            Write keepsake notes &amp; personal letters sealed in your browser—opened by your trusted circle only when it&apos;s time.
          </p>

          {/* Interactive 3D Pointer-Tilted Keepsake Envelope */}
          <div
            className="mt-10 mb-6 w-full max-w-md"
            onMouseMove={handleEnvelopeMove}
            onMouseLeave={resetEnvelopeTilt}
          >
            <div
              role="button"
              tabIndex={0}
              onClick={toggleEnvelope}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  toggleEnvelope();
                }
              }}
              data-open={envelopeOpen}
              style={{
                transform: `perspective(1100px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                transition: "transform 0.18s ease-out",
              }}
              aria-label={envelopeOpen ? "Seal keepsake preview" : "Unseal keepsake preview"}
              className="gbh-envelope-stage relative mx-auto w-full h-56 flex flex-col items-center justify-end cursor-pointer select-none focus:outline-none"
            >
              {/* Specular moving highlight */}
              <div
                aria-hidden="true"
                style={{
                  background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.42), transparent 60%)`,
                }}
                className="pointer-events-none absolute inset-x-6 bottom-0 h-36 z-30 mix-blend-soft-light"
              />

              {/* Sliding handwritten keepsake letter */}
              <div className="gbh-letter-sheet relative w-full max-w-[305px] rounded-xl border border-[#c59b57] bg-[#fffdf9] px-5 py-4 shadow-xl text-center">
                <span className="inline-flex items-center gap-1 font-futura text-[9px] uppercase tracking-[0.22em] text-[#8c6b3b] font-bold">
                  <Sparkles className="w-2.5 h-2.5" /> P.S. I Love You
                </span>
                <p className="font-handwritten text-xl text-[#6d1f32] mt-1 leading-snug">
                  &ldquo;The spare key is behind the red atlas—and I love you more than words.&rdquo;
                </p>
              </div>

              {/* Envelope Pocket */}
              <div className="relative z-20 -mt-5 w-full max-w-[340px] h-32 border-2 border-[#c59b57] bg-[#eed7d4] shadow-2xl shadow-[#6d1f32]/20 overflow-hidden">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 400 140"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full"
                >
                  <polygon points="0,0 200,82 0,140" fill="#f5e3e0" stroke="#c59b57" strokeWidth="1.2" />
                  <polygon points="400,0 200,82 400,140" fill="#f5e3e0" stroke="#c59b57" strokeWidth="1.2" />
                  <polygon points="0,140 200,66 400,140" fill="#fbf5eb" stroke="#c59b57" strokeWidth="1.5" />
                </svg>
                <div className="relative z-10 h-full flex items-end justify-center pb-3">
                  <span className="font-futura text-[10px] uppercase tracking-[0.22em] text-[#6d1f32] font-semibold bg-[#fbf5eb]/95 px-3 py-0.5 border border-[#c59b57]/70">
                    {envelopeOpen ? "Tap to Fold & Reseal" : "Tap Wax Seal to Unseal"}
                  </span>
                </div>
              </div>

              {/* Hinged 3D Flap */}
              <div
                aria-hidden="true"
                className="gbh-flap absolute inset-x-0 bottom-[6.2rem] mx-auto max-w-[340px] h-16 pointer-events-none"
              >
                <svg viewBox="0 0 400 100" preserveAspectRatio="none" className="w-full h-full drop-shadow-sm">
                  <polygon points="0,0 400,0 200,98" fill="#e9c8c4" stroke="#c59b57" strokeWidth="2" />
                </svg>
              </div>

              {/* Pulsing Burgundy Wax Seal */}
              <div
                aria-hidden="true"
                className="gbh-wax-seal animate-seal-pulse absolute left-1/2 bottom-[5.1rem] -translate-x-1/2 z-40 w-12 h-12 rounded-full bg-[#6d1f32] border-2 border-[#c59b57] text-[#f6e0b5] flex items-center justify-center"
              >
                <span className="font-serif-display italic text-xl font-bold">ily</span>
              </div>
            </div>
          </div>

          {/* Editorial 3-Step Story Strip (no clunky widgets!) */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 font-futura text-[11px] uppercase tracking-[0.18em] text-[#6d1f32]/85 font-semibold">
            <span>I. Encrypted in Browser</span>
            <span className="text-[#c59b57]">·</span>
            <span>II. Split Across M-of-N Circle</span>
            <span className="text-[#c59b57]">·</span>
            <span>III. Offline Recovery Kit</span>
          </div>

          <div className="mt-7">
            <a
              href="#auth-ledger"
              className="gbh-cta-pill h-14 px-9 rounded-full inline-flex items-center gap-2.5 font-futura text-sm uppercase tracking-[0.16em] font-semibold"
            >
              Start Your Vault <ArrowRight className="w-4 h-4" />
            </a>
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
                    className="w-full rounded-xl border border-[#c59b57]/75 bg-[#fffdf9] px-3.5 py-2.5 text-sm text-[#281b1e] focus:outline-none focus:ring-2 focus:ring-[#6d1f32]/20 focus:border-[#6d1f32]"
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
                  className="w-full rounded-xl border border-[#c59b57]/75 bg-[#fffdf9] px-3.5 py-2.5 text-sm text-[#281b1e] focus:outline-none focus:ring-2 focus:ring-[#6d1f32]/20 focus:border-[#6d1f32]"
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
                  className="w-full rounded-xl border border-[#c59b57]/75 bg-[#fffdf9] px-3.5 py-2.5 text-sm text-[#281b1e] focus:outline-none focus:ring-2 focus:ring-[#6d1f32]/20 focus:border-[#6d1f32]"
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
