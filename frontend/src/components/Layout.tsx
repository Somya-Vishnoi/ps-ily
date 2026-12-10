import type { ReactNode } from "react";
import { Flower2, Lock, LogOut } from "lucide-react";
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
    <div className="min-h-screen flex flex-col text-[#252a27]">
      <header className="no-print border-b border-[#e8e0d2] bg-[#fffdf9]/85 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#2f5d50] text-[#fbf9f3] flex items-center justify-center shadow-xs">
              <Flower2 className="w-4 h-4" />
            </div>
            <div>
              <span className="font-serif-display text-2xl tracking-tight leading-none block">
                P.S. ily
              </span>
              <span className="text-[11px] uppercase tracking-widest text-[#6b726d]">
                {trusteeMode ? "Sealed Keepsake Letters" : "Sealed Keepsake Vault"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user && !trusteeMode && (
              <>
                <span className="hidden sm:inline text-sm text-[#555d58]">
                  {user.display_name}
                </span>
                {hasUnlockedDek && onLockVault && (
                  <button
                    type="button"
                    onClick={onLockVault}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d6cfc0] text-xs font-medium text-[#2f5d50] hover:bg-[#f2efe8] transition-colors cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Lock Vault
                  </button>
                )}
                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#e6e1d6] text-xs font-medium text-[#555d58] hover:bg-[#f2efe8] transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign out
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8">
        {children}
      </main>

      <footer className="no-print border-t border-[#e6e1d6] bg-white/60 py-5 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#6b726d]">
          <p className="font-medium text-[#4a524d]">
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
