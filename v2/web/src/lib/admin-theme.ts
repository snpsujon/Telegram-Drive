export type AdminThemeMode = "classic" | "light" | "futuristic";

export const ADMIN_THEME_STORAGE_KEY = "td_admin_theme";

export const ADMIN_THEME_MODES: {
  id: AdminThemeMode;
  label: string;
  description: string;
}[] = [
  { id: "classic", label: "Classic", description: "Telegram-style dark" },
  { id: "light", label: "Light", description: "Clean daylight UI" },
  { id: "futuristic", label: "Futuristic", description: "Glass & neon accents" },
];

export function isAdminThemeMode(value: string): value is AdminThemeMode {
  return value === "classic" || value === "light" || value === "futuristic";
}

export function readStoredAdminTheme(): AdminThemeMode {
  if (typeof window === "undefined") return "classic";
  try {
    const raw = localStorage.getItem(ADMIN_THEME_STORAGE_KEY);
    if (raw && isAdminThemeMode(raw)) return raw;
  } catch {
    /* ignore */
  }
  return "classic";
}

export function storeAdminTheme(mode: AdminThemeMode): void {
  try {
    localStorage.setItem(ADMIN_THEME_STORAGE_KEY, mode);
  } catch {
    /* ignore */
  }
}
