import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { api, ApiError } from "./api/client";
import { Layout } from "./components/Layout";
import { AuthPage } from "./pages/AuthPage";
import { CheckinPage } from "./pages/CheckinPage";
import { DashboardPage } from "./pages/DashboardPage";
import { UnlockPortalPage } from "./pages/UnlockPortalPage";
import type { User, Vault } from "./types";

const SetupWizardPage = lazy(() =>
  import("./pages/SetupWizardPage").then((m) => ({ default: m.SetupWizardPage })),
);

function AppShell() {
  const location = useLocation();
  const isTrusteePortal = location.pathname.startsWith("/unlock/");
  const isPublicRoute =
    isTrusteePortal || location.pathname.startsWith("/checkin");

  const [user, setUser] = useState<User | null>(null);
  const [vault, setVault] = useState<Vault | null>(null);
  const [dek, setDek] = useState<Uint8Array | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);

  const clearMemoryKey = useCallback(() => {
    setDek((prev) => {
      if (prev) prev.fill(0);
      return null;
    });
  }, []);

  const loadOwnerSession = useCallback(async () => {
    setBootstrapping(true);
    try {
      const currentUser = await api.me();
      setUser(currentUser);
      try {
        const userVault = await api.getVault();
        setVault(userVault);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          setVault(null);
        }
      }
    } catch {
      setUser(null);
      setVault(null);
    } finally {
      setBootstrapping(false);
    }
  }, []);

  useEffect(() => {
    if (isPublicRoute) {
      setBootstrapping(false);
      return;
    }
    void loadOwnerSession();
  }, [isPublicRoute, loadOwnerSession]);

  const handleLogout = async () => {
    clearMemoryKey();
    await api.logout();
    setUser(null);
    setVault(null);
  };

  return (
    <Layout
      user={user}
      hasUnlockedDek={dek !== null}
      onLockVault={clearMemoryKey}
      onLogout={handleLogout}
      trusteeMode={isTrusteePortal}
    >
      <Routes>
        <Route path="/checkin" element={<CheckinPage />} />
        <Route path="/checkin/:token" element={<CheckinPage />} />
        <Route path="/unlock/:token" element={<UnlockPortalPage />} />
        <Route
          path="/"
          element={
            bootstrapping ? (
              <div className="py-16 text-center text-sm text-[#6b726d]">
                Loading vault session...
              </div>
            ) : !user ? (
              <AuthPage
                onAuthenticated={async (loggedUser) => {
                  setUser(loggedUser);
                  try {
                    const userVault = await api.getVault();
                    setVault(userVault);
                  } catch {
                    setVault(null);
                  }
                }}
              />
            ) : !vault ? (
              <Suspense
                fallback={
                  <div className="py-16 text-center text-sm text-[#6b726d]">
                    Preparing vault setup...
                  </div>
                }
              >
                <SetupWizardPage
                  onVaultCreated={(created, memoryDek) => {
                    setVault(created);
                    setDek(memoryDek);
                  }}
                />
              </Suspense>
            ) : (
              <DashboardPage
                vault={vault}
                dek={dek}
                onDekUnlocked={(recovered) => setDek(recovered)}
                onVaultUpdated={(updated) => setVault(updated)}
              />
            )
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}

export default App;
