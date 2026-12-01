import { getClientPlatform } from "./platform";

const ACCESS_KEY = "td_access";
const REFRESH_KEY = "td_refresh";
const COOKIE_ACCESS = "td_access";

export type AuthTokens = {
  access_token: string;
  refresh_token: string;
  expires_at: string;
  token_type: string;
};

export type AuthUser = {
  id: string;
  email: string;
  plan?: string;
  account_limit?: number;
  email_verified?: boolean;
  totp_enabled?: boolean;
  impersonation?: boolean;
};

export function setTokens(tokens: AuthTokens): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(ACCESS_KEY, tokens.access_token);
  localStorage.setItem(REFRESH_KEY, tokens.refresh_token);
  if (getClientPlatform() === "web" && typeof document !== "undefined") {
    const maxAge = 15 * 60;
    document.cookie = `${COOKIE_ACCESS}=${encodeURIComponent(tokens.access_token)}; path=/; max-age=${maxAge}; SameSite=Lax`;
  }
}

export function clearTokens(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  if (getClientPlatform() === "web" && typeof document !== "undefined") {
    document.cookie = `${COOKIE_ACCESS}=; path=/; max-age=0`;
  }
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(REFRESH_KEY);
}

export function isLoggedIn(): boolean {
  return !!getAccessToken();
}
