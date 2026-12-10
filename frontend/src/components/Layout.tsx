import type { ReactNode } from "react";
import { KeyRound, Lock, LogOut } from "lucide-react";
import type { User } from "../types";

interface LayoutProps {
  children: ReactNode;
  user?: User | null;
  hasUnlockedDek?: boolean;
  onLockVault?: () => void;
  onLogout?: () => void;
  trusteeMode?: boolean;
}

export function Layout({
  children,
  user,
  hasUnlockedDek,
  onLockVault,
  onLogout,
  trusteeMode = false,
}: LayoutProps) {
  return (
    <div className="relative min-h-screen flex flex-col text-[#281b1e]">
      <div aria-hidden="true" className="no-print paper-grain pointer-events-none fixed inset-0 z-50" />

      {/* Mendl's Top Awning Ribbon */}
      <div className="no-print h-2 w-full mendls-stripe border-b border-[#c59b57]/50" />

      <header className="no-print border-b border-[#c59b57]/45 bg-[#fbf5eb]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-[1232px] mx-auto px-4 sm:px-6 h-18 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#6d1f32] text-[#f6e0b5] border border-[#c59b57] flex items-center justify-center shadow-xs">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <span className="font-serif-display text-2xl font-bold tracking-tight leading-none block text-[#6d1f32]">
                P.S. ily
              </span>
              <span className="font-futura text-[9px] uppercase tracking-[0.26em] text-[#8c6b3b] font-semibold">
                {trusteeMode ? "Sealed Keepsake Correspondence" : "Society of the Crossed Keys"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {user && !trusteeMode && (
              <>
                <span className="hidden sm:inline text-xs font-futura uppercase tracking-[0.14em] text-[#6d1f32]/80 mr-1">
                  {user.display_name}
                </span>
                {hasUnlockedDek && onLockVault && (
                  <button
                    type="button"
                    onClick={onLockVault}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#c59b57] bg-[#fffdf8] text-[11px] font-futura uppercase tracking-[0.12em] font-semibold text-[#6d1f32] hover:bg-[#f4e0de] transition-colors cursor-pointer"
                  >
                    <Lock className="w-3 h-3" />
                    Lock Vault
                  </button>
                )}
                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#6d1f32]/25 bg-white/60 text-[11px] font-futura uppercase tracking-[0.12em] font-semibold text-[#5a3b41] hover:bg-[#f4e0de] transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3 h-3" />
                    Sign out
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1232px] w-full mx-auto px-4 sm:px-6 py-8 relative z-10">
        {children}
      </main>

      <footer className="no-print border-t border-[#c59b57]/45 bg-[#fbf5eb]/85 py-6 px-4 sm:px-6 relative z-10">
        <div className="max-w-[1232px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#6d4f54]">
          <p className="font-semibold text-[#6d1f32]">
            Not a legal will / not legally binding.
          </p>
          {!trusteeMode && (
            <p>
              The server stores zero keys and zero plaintext; trust shifts to the open-source client code it serves.
            </p>
          )}
        </div>
      </footer>
    </div>
  );
}
