import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import React, { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AddWordModal } from "./components/AddWordModal";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { FloatingDock } from "./components/FloatingDock";
import { UiFeedback } from "./components/UiFeedback";
import { useSyncTimezone } from "./hooks/useWords";
import { authClient } from "./lib/auth-client";
import { EarlierIssuesPage } from "./pages/EarlierIssuesPage";
import { HomePage } from "./pages/HomePage";
import { PaywallPage } from "./pages/PaywallPage";
import { PracticePage } from "./pages/PracticePage";
import { ProgressPage } from "./pages/ProgressPage";
import { ReadingPage } from "./pages/ReadingPage";
import { SignInPage } from "./pages/SignInPage";
import { TodayPage } from "./pages/TodayPage";
import { VaultPage } from "./pages/VaultPage";
import { useAppearanceStore } from "./store/useAppearanceStore";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

const DOCK_PATHS = new Set(["/", "/today", "/practice"]);

function AuthenticatedApp() {
  const location = useLocation();
  const navigate = useNavigate();
  const [addVisible, setAddVisible] = useState(false);

  useSyncTimezone(true);

  // Global keyboard shortcut: Cmd/Ctrl + K opens Add Word modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAddVisible(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const showDock = DOCK_PATHS.has(location.pathname);

  return (
    <>
      <Routes>
        <Route path="/" element={<HomePage onOpenAddWord={() => setAddVisible(true)} />} />
        <Route path="/today" element={<TodayPage onOpenAddWord={() => setAddVisible(true)} />} />
        <Route path="/reading" element={<ReadingPage />} />
        <Route path="/reading/:paragraphId" element={<ReadingPage />} />
        <Route path="/issues" element={<EarlierIssuesPage />} />
        <Route path="/practice" element={<PracticePage onOpenAddWord={() => setAddVisible(true)} />} />
        <Route path="/vault" element={<VaultPage onOpenAddWord={() => setAddVisible(true)} />} />
        <Route path="/progress" element={<ProgressPage />} />
        <Route path="/pro" element={<PaywallPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {showDock ? <FloatingDock onPressAdd={() => setAddVisible(true)} /> : null}

      <AddWordModal
        visible={addVisible}
        onClose={() => setAddVisible(false)}
        onAdded={() => {
          if (location.pathname !== "/vault" && location.pathname !== "/") {
            navigate("/");
          }
        }}
      />
    </>
  );
}

function AppShell() {
  const { data: session, isPending } = authClient.useSession();
  const blackAndWhite = useAppearanceStore((s) => s.blackAndWhite);

  useEffect(() => {
    document.documentElement.dataset.theme = blackAndWhite ? "mono" : "color";
  }, [blackAndWhite]);

  if (isPending) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "var(--bg)",
        }}
      >
        <Loader2 size={22} className="smara-spin" color="var(--accent)" />
      </div>
    );
  }

  return (
    <>
      {session ? (
        <AuthenticatedApp />
      ) : (
        <Routes>
          <Route path="*" element={<SignInPage />} />
        </Routes>
      )}
      <UiFeedback />
    </>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AppShell />
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
