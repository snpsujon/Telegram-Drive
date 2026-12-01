import { getApiUrl } from "@/lib/api-url";
import { getAdminKey } from "@/lib/admin-auth";

export type SubscriptionPlan = {
  slug: string;
  display_name: string;
  description: string;
  price_usd_cents: number;
  price_bdt_cents: number;
  max_telegram_accounts: number;
  features: string[];
  sort_order: number;
  enabled: boolean;
  highlighted: boolean;
  is_default: boolean;
};

export type PaymentGateway = {
  id: string;
  display_name: string;
  provider: string;
  region: string;
  enabled: boolean;
  configured: boolean;
  sandbox: boolean;
  sort_order: number;
  config_hint?: string;
};

export type GatewayConfigField = {
  key: string;
  label: string;
  secret: boolean;
  set: boolean;
  masked?: string;
};

export type GatewayConfigView = {
  gateway_id: string;
  sandbox: boolean;
  has_db_config: boolean;
  fields: GatewayConfigField[];
};

export type AdminUser = {
  id: string;
  email: string;
  plan: string;
  role: string;
  suspended: boolean;
  email_verified: boolean;
  email_verified_at?: string | null;
  google_linked: boolean;
  has_password: boolean;
  totp_enabled: boolean;
  tg_account_count: number;
  tg_account_limit: number;
  tg_account_limit_override?: number | null;
  plan_tg_limit: number;
  bytes_uploaded_month: number;
  bytes_downloaded_month: number;
  usage_month?: string;
  bandwidth_gb_month: number;
  bandwidth_gb_month_override?: number | null;
  plan_bandwidth_gb_month: number;
  created_at: string;
};

export type AdminUserListParams = {
  search?: string;
  plan?: string;
  status?: string;
  role?: string;
  verified?: string;
  page?: number;
  per_page?: number;
};

export type AdminUserListResult = {
  users: AdminUser[];
  total: number;
  page: number;
  per_page: number;
  total_pages: number;
};

export type AdminOverview = {
  users_total: number;
  gateways_enabled: number;
  gateways_total: number;
  recent_checkouts: PaymentCheckout[];
  recent_audit: AuditEntry[];
};

export type PaymentCheckout = {
  id: string;
  user_id: string;
  user_email?: string;
  gateway_id: string;
  plan: string;
  amount_cents: number;
  currency: string;
  status: string;
  created_at: string;
};

export type AuditEntry = {
  id: string;
  action: string;
  target_user_id?: string;
  admin_label: string;
  created_at: string;
};

export type ImpersonateResult = {
  access_token: string;
  expires_at: string;
  token_type: string;
  impersonation: boolean;
  user: { id: string; email: string; plan: string };
};

async function adminFetch(path: string, init?: RequestInit) {
  const key = getAdminKey();
  const res = await fetch(`${getApiUrl()}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "X-Admin-Key": key,
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error ?? res.statusText);
  }
  return data;
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  return adminFetch("/admin/overview") as Promise<AdminOverview>;
}

export async function listAdminPlans(): Promise<SubscriptionPlan[]> {
  const data = (await adminFetch("/admin/plans")) as { plans: SubscriptionPlan[] };
  return data.plans ?? [];
}

export async function createAdminPlan(
  plan: Omit<SubscriptionPlan, "slug"> & { slug: string }
): Promise<SubscriptionPlan> {
  return adminFetch("/admin/plans", {
    method: "POST",
    body: JSON.stringify(plan),
  }) as Promise<SubscriptionPlan>;
}

export async function updateAdminPlan(
  slug: string,
  plan: Omit<SubscriptionPlan, "slug">
): Promise<SubscriptionPlan> {
  return adminFetch(`/admin/plans/${slug}`, {
    method: "PUT",
    body: JSON.stringify(plan),
  }) as Promise<SubscriptionPlan>;
}

export async function deleteAdminPlan(slug: string): Promise<void> {
  const key = getAdminKey();
  const res = await fetch(`${getApiUrl()}/admin/plans/${slug}`, {
    method: "DELETE",
    headers: { "X-Admin-Key": key },
  });
  if (!res.ok && res.status !== 204) {
    const data = await res.json().catch(() => ({}));
    throw new Error((data as { error?: string }).error ?? res.statusText);
  }
}

export async function listAdminGateways(): Promise<PaymentGateway[]> {
  const data = (await adminFetch("/admin/gateways")) as { gateways: PaymentGateway[] };
  return data.gateways ?? [];
}

export async function syncAdminGateways(): Promise<PaymentGateway[]> {
  const data = (await adminFetch("/admin/gateways/sync", { method: "POST" })) as {
    gateways: PaymentGateway[];
  };
  return data.gateways ?? [];
}

export async function fetchGatewayConfig(id: string): Promise<GatewayConfigView> {
  return adminFetch(`/admin/gateways/${id}/config`) as Promise<GatewayConfigView>;
}

export async function saveGatewayConfig(
  id: string,
  body: { sandbox: boolean; fields: Record<string, string> }
): Promise<void> {
  await adminFetch(`/admin/gateways/${id}/config`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export async function clearGatewayConfig(id: string): Promise<void> {
  await adminFetch(`/admin/gateways/${id}/config`, {
    method: "PUT",
    body: JSON.stringify({ clear: true }),
  });
}

export async function setGatewayEnabled(id: string, enabled: boolean): Promise<void> {
  await adminFetch(`/admin/gateways/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ enabled }),
  });
}

function normalizeAdminUser(raw: Record<string, unknown>): AdminUser {
  const num = (v: unknown, fallback = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  const optInt = (v: unknown): number | null | undefined => {
    if (v === null || v === undefined || v === "") return v === null ? null : undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  };
  const planBw = num(raw.plan_bandwidth_gb_month ?? raw.PlanBandwidthGBMonth, 10);
  const bwOverride = optInt(raw.bandwidth_gb_month_override ?? raw.BandwidthGBMonthOverride);
  let bandwidthGb = num(raw.bandwidth_gb_month ?? raw.BandwidthGBMonth, planBw);
  if (bwOverride != null) bandwidthGb = bwOverride;

  return {
    id: String(raw.id ?? raw.ID ?? ""),
    email: String(raw.email ?? raw.Email ?? ""),
    plan: String(raw.plan ?? raw.Plan ?? "free"),
    role: String(raw.role ?? raw.Role ?? "user"),
    suspended: Boolean(raw.suspended ?? raw.Suspended),
    email_verified: Boolean(raw.email_verified ?? raw.EmailVerified),
    email_verified_at:
      raw.email_verified_at != null ? String(raw.email_verified_at) : null,
    google_linked: Boolean(raw.google_linked ?? raw.GoogleLinked),
    has_password: Boolean(raw.has_password ?? raw.HasPassword ?? true),
    totp_enabled: Boolean(raw.totp_enabled ?? raw.TOTPEnabled),
    tg_account_count: num(raw.tg_account_count ?? raw.TgAccounts),
    tg_account_limit: num(raw.tg_account_limit ?? raw.TgAccountLimit, 1),
    tg_account_limit_override: optInt(raw.tg_account_limit_override ?? raw.TgAccountLimitOverride) ?? null,
    plan_tg_limit: num(raw.plan_tg_limit ?? raw.PlanTgLimit, 1),
    bytes_uploaded_month: num(raw.bytes_uploaded_month ?? raw.BytesUploadedMonth),
    bytes_downloaded_month: num(raw.bytes_downloaded_month ?? raw.BytesDownloadedMonth),
    usage_month: String(raw.usage_month ?? raw.UsageMonth ?? ""),
    bandwidth_gb_month: bandwidthGb,
    bandwidth_gb_month_override: bwOverride ?? null,
    plan_bandwidth_gb_month: planBw,
    created_at: String(raw.created_at ?? raw.CreatedAt ?? ""),
  };
}

export async function listAdminUsers(
  params: AdminUserListParams = {}
): Promise<AdminUserListResult> {
  const q = new URLSearchParams();
  if (params.search) q.set("search", params.search);
  if (params.plan) q.set("plan", params.plan);
  if (params.status) q.set("status", params.status);
  if (params.role) q.set("role", params.role);
  if (params.verified) q.set("verified", params.verified);
  if (params.page) q.set("page", String(params.page));
  if (params.per_page) q.set("per_page", String(params.per_page));
  const qs = q.toString();
  const data = (await adminFetch(`/admin/users${qs ? `?${qs}` : ""}`)) as AdminUserListResult & {
    users?: Record<string, unknown>[];
  };
  return {
    ...data,
    users: (data.users ?? []).map((u) =>
      normalizeAdminUser(u as Record<string, unknown>)
    ),
  };
}

export async function patchAdminUser(
  id: string,
  patch: {
    plan?: string;
    suspended?: boolean;
    tg_account_limit?: number;
    clear_tg_account_limit?: boolean;
    bandwidth_gb_month?: number;
    clear_bandwidth_gb_month?: boolean;
    email?: string;
    email_verified?: boolean;
    role?: string;
  }
): Promise<void> {
  await adminFetch(`/admin/users/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export async function impersonateUser(id: string): Promise<ImpersonateResult> {
  return adminFetch(`/admin/users/${id}/impersonate`, { method: "POST" }) as Promise<ImpersonateResult>;
}

export async function listAdminCheckouts(): Promise<PaymentCheckout[]> {
  const data = (await adminFetch("/admin/checkouts")) as { checkouts: PaymentCheckout[] };
  return data.checkouts ?? [];
}

export async function listAdminAudit(): Promise<AuditEntry[]> {
  const data = (await adminFetch("/admin/audit")) as { entries: AuditEntry[] };
  return data.entries ?? [];
}

export type SMTPConfigField = {
  key: string;
  label: string;
  secret: boolean;
  set: boolean;
  masked?: string;
};

export type SMTPConfigView = {
  key: string;
  configured: boolean;
  enabled: boolean;
  fields: SMTPConfigField[];
  /** Google OAuth only — exact URI to add in Google Cloud Console */
  redirect_uri?: string;
};

export type EmailVerificationSettings = {
  key: string;
  enabled: boolean;
};

export async function fetchSMTPConfig(): Promise<SMTPConfigView> {
  return adminFetch("/admin/smtp/config") as Promise<SMTPConfigView>;
}

export async function saveSMTPConfig(
  fields: Record<string, string>,
  clear = false,
  enabled?: boolean
): Promise<SMTPConfigView> {
  const body = clear ? { clear: true } : { fields, ...(enabled !== undefined ? { enabled } : {}) };
  return adminFetch("/admin/smtp/config", {
    method: "PUT",
    body: JSON.stringify(body),
  }) as Promise<SMTPConfigView>;
}

export async function setSMTPEnabled(enabled: boolean): Promise<SMTPConfigView> {
  return adminFetch("/admin/smtp", {
    method: "PATCH",
    body: JSON.stringify({ enabled }),
  }) as Promise<SMTPConfigView>;
}

export async function testSMTP(to: string): Promise<void> {
  await adminFetch("/admin/smtp/test", {
    method: "POST",
    body: JSON.stringify({ to }),
  });
}

export async function fetchGoogleOAuthConfig(): Promise<SMTPConfigView> {
  return adminFetch("/admin/oauth/google/config") as Promise<SMTPConfigView>;
}

export async function saveGoogleOAuthConfig(
  fields: Record<string, string>,
  clear = false,
  enabled?: boolean
): Promise<SMTPConfigView> {
  const body = clear ? { clear: true } : { fields, ...(enabled !== undefined ? { enabled } : {}) };
  return adminFetch("/admin/oauth/google/config", {
    method: "PUT",
    body: JSON.stringify(body),
  }) as Promise<SMTPConfigView>;
}

export async function setGoogleOAuthEnabled(enabled: boolean): Promise<SMTPConfigView> {
  return adminFetch("/admin/oauth/google", {
    method: "PATCH",
    body: JSON.stringify({ enabled }),
  }) as Promise<SMTPConfigView>;
}

export async function fetchEmailVerificationSettings(): Promise<EmailVerificationSettings> {
  return adminFetch("/admin/auth/email-verification") as Promise<EmailVerificationSettings>;
}

export async function setEmailVerificationEnabled(enabled: boolean): Promise<EmailVerificationSettings> {
  return adminFetch("/admin/auth/email-verification", {
    method: "PATCH",
    body: JSON.stringify({ enabled }),
  }) as Promise<EmailVerificationSettings>;
}

export type SiteConfigField = {
  key: string;
  label: string;
  secret: boolean;
  set: boolean;
  masked?: string;
};

export type PlatformDownloadConfig = {
  enabled: boolean;
  url: string;
  label?: string;
};

export type SiteConfigView = {
  key: string;
  configured: boolean;
  fields: SiteConfigField[];
  ga_enabled: boolean;
  recaptcha_enabled: boolean;
  downloads_section_enabled: boolean;
  downloads?: Record<string, PlatformDownloadConfig>;
};

export async function fetchSiteConfig(): Promise<SiteConfigView> {
  return adminFetch("/admin/site/config") as Promise<SiteConfigView>;
}

export async function saveSiteConfig(
  fields: Record<string, string>,
  gaEnabled: boolean,
  recaptchaEnabled: boolean,
  downloadsSectionEnabled: boolean,
  downloads: Record<string, PlatformDownloadConfig>
): Promise<SiteConfigView> {
  return adminFetch("/admin/site/config", {
    method: "PUT",
    body: JSON.stringify({
      fields,
      ga_enabled: gaEnabled,
      recaptcha_enabled: recaptchaEnabled,
      downloads_section_enabled: downloadsSectionEnabled,
      downloads,
    }),
  }) as Promise<SiteConfigView>;
}

export async function uploadSiteAsset(
  kind: "logo" | "favicon" | "og",
  file: File
): Promise<{ url: string }> {
  const key = getAdminKey();
  const form = new FormData();
  form.append("kind", kind);
  form.append("file", file);
  const res = await fetch(`${getApiUrl()}/admin/site/assets`, {
    method: "POST",
    headers: key ? { "X-Admin-Key": key } : {},
    body: form,
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? res.statusText);
  }
  return res.json() as Promise<{ url: string }>;
}

export async function uploadSiteDownload(
  platform: "windows" | "mac" | "android" | "ios",
  file: File
): Promise<{ url: string }> {
  const key = getAdminKey();
  if (!key) {
    throw new Error("Admin API key missing — sign in at /admin/login");
  }
  const apiUrl = getApiUrl();
  const form = new FormData();
  form.append("platform", platform);
  form.append("file", file);
  let res: Response;
  try {
    res = await fetch(`${apiUrl}/admin/site/downloads`, {
      method: "POST",
      headers: { "X-Admin-Key": key },
      body: form,
    });
  } catch {
    throw new Error(
      `Cannot reach API at ${apiUrl}. Start the API (cd v2/api && go run ./cmd/server) and restart it after pulling updates.`
    );
  }
  if (res.status === 404) {
    throw new Error(
      "Upload endpoint not found — restart the API server so /admin/site/downloads is registered."
    );
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? res.statusText);
  }
  return res.json() as Promise<{ url: string }>;
}
