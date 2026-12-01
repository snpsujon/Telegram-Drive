/** Base URL of the v2 web app (for /privacy and other pages opened externally). */
export function getWebAppUrl(): string {
  const fromEnv = import.meta.env.VITE_WEB_URL;
  if (typeof fromEnv === "string" && fromEnv.trim()) {
    return fromEnv.trim().replace(/\/$/, "");
  }
  return "http://localhost:3000";
}

export function privacyPolicyUrl(): string {
  return `${getWebAppUrl()}/privacy`;
}

/** Web app account settings (subscription, billing). */
export function billingSettingsUrl(): string {
  return `${getWebAppUrl()}/settings`;
}

/** Web app register page (used as a fallback if reCAPTCHA is required). */
export function registerUrl(): string {
  return `${getWebAppUrl()}/register`;
}
