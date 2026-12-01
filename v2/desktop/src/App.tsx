import { useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { isLoggedIn } from "@tgdrive/client/auth";
import { GuestRoute, ProtectedRoute } from "./components/ProtectedRoute";
import { OAuthDeepLinkListener } from "./components/OAuthDeepLinkListener";
import { UpdateBanner } from "./components/UpdateBanner";
import { useUpdateCheck } from "./hooks/useUpdateCheck";
import { AuthenticatedLayout } from "./layouts/AuthenticatedLayout";
import DashboardPage from "./pages/DashboardPage";
import CommandCenterPage from "./pages/CommandCenterPage";
import LinkPage from "./pages/LinkPage";
import LoginPage from "./pages/LoginPage";
import OAuthCompletePage from "./pages/OAuthCompletePage";
import RegisterPage from "./pages/RegisterPage";
import SettingsPage from "./pages/SettingsPage";
import TransfersPage from "./pages/TransfersPage";
import { isAndroid } from "./lib/platform";

function RootRedirect() {
  return <Navigate to={isLoggedIn() ? "/dashboard" : "/login"} replace />;
}

export default function App() {
  const [oauthError, setOauthError] = useState<string | null>(null);
  const {
    available,
    version,
    downloading,
    progress,
    downloadAndInstall,
    dismissUpdate,
  } = useUpdateCheck();

  return (
    <BrowserRouter>
      <OAuthDeepLinkListener onError={setOauthError} />
      {!isAndroid() && (
        <UpdateBanner
          available={available}
          version={version}
          downloading={downloading}
          progress={progress}
          onUpdate={() => void downloadAndInstall()}
          onDismiss={dismissUpdate}
        />
      )}
      <Routes>
        <Route element={<GuestRoute />}>
          <Route
            path="/login"
            element={<LoginPage oauthError={oauthError} onClearOauthError={() => setOauthError(null)} />}
          />
          <Route path="/register" element={<RegisterPage />} />
        </Route>
        <Route path="/auth/oauth-complete" element={<OAuthCompletePage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<AuthenticatedLayout />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/hub" element={<CommandCenterPage />} />
            <Route path="/transfers" element={<TransfersPage />} />
            <Route path="/link" element={<LinkPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
        </Route>
        <Route path="/" element={<RootRedirect />} />
        <Route path="*" element={<RootRedirect />} />
      </Routes>
    </BrowserRouter>
  );
}
