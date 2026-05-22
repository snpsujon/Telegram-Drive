const ADMIN_KEY_STORAGE = "td_admin_api_key";
const ADMIN_RESTORE_ACCESS = "td_admin_restore_access";
const ADMIN_RESTORE_REFRESH = "td_admin_restore_refresh";

export function getAdminKey(): string {
  if (typeof window === "undefined") {
    return process.env.NEXT_PUBLIC_ADMIN_API_KEY ?? "";
  }
  return sessionStorage.getItem(ADMIN_KEY_STORAGE) ?? process.env.NEXT_PUBLIC_ADMIN_API_KEY ?? "";
}

export function setAdminKey(key: string): void {
  sessionStorage.setItem(ADMIN_KEY_STORAGE, key.trim());
}

export function clearAdminKey(): void {
  sessionStorage.removeItem(ADMIN_KEY_STORAGE);
}

export function hasAdminKey(): boolean {
  return getAdminKey().length > 0;
}

export function saveTokenBackup(): void {
  const access = localStorage.getItem("td_access");
  const refresh = localStorage.getItem("td_refresh");
  if (access) sessionStorage.setItem(ADMIN_RESTORE_ACCESS, access);
  if (refresh) sessionStorage.setItem(ADMIN_RESTORE_REFRESH, refresh);
}

export function restoreTokenBackup(): boolean {
  const access = sessionStorage.getItem(ADMIN_RESTORE_ACCESS);
  const refresh = sessionStorage.getItem(ADMIN_RESTORE_REFRESH);
  if (!access) return false;
  localStorage.setItem("td_access", access);
  if (refresh) localStorage.setItem("td_refresh", refresh);
  document.cookie = `td_access=${encodeURIComponent(access)}; path=/; max-age=900; SameSite=Lax`;
  sessionStorage.removeItem(ADMIN_RESTORE_ACCESS);
  sessionStorage.removeItem(ADMIN_RESTORE_REFRESH);
  return true;
}
