const KEY = "td_active_tg_account";

export function getSelectedAccountId(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(KEY);
}

export function setSelectedAccountId(id: string | null): void {
  if (typeof window === "undefined") return;
  if (id) localStorage.setItem(KEY, id);
  else localStorage.removeItem(KEY);
  window.dispatchEvent(new CustomEvent("td-account-changed", { detail: id }));
}
