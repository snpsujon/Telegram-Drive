"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { readStoredAdminTheme, storeAdminTheme, type AdminThemeMode } from "@/lib/admin-theme";

type AdminThemeContextValue = {
  theme: AdminThemeMode;
  setTheme: (mode: AdminThemeMode) => void;
};

const AdminThemeContext = createContext<AdminThemeContextValue | null>(null);

export function AdminThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<AdminThemeMode>("classic");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setThemeState(readStoredAdminTheme());
    setReady(true);
  }, []);

  const setTheme = useCallback((mode: AdminThemeMode) => {
    setThemeState(mode);
    storeAdminTheme(mode);
  }, []);

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);

  return (
    <AdminThemeContext.Provider value={value}>
      <div
        className={`admin-root min-h-screen ${ready ? "admin-root--ready" : ""}`}
        data-admin-theme={theme}
        suppressHydrationWarning
      >
        {children}
      </div>
    </AdminThemeContext.Provider>
  );
}

export function useAdminTheme() {
  const ctx = useContext(AdminThemeContext);
  if (!ctx) {
    throw new Error("useAdminTheme must be used within AdminThemeProvider");
  }
  return ctx;
}
