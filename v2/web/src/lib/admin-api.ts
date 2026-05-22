import { API_URL } from "@/lib/api";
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
  tg_account_count: number;
  tg_account_limit: number;
  tg_account_limit_override?: number | null;
  plan_tg_limit: number;
  created_at: string;
};

export type AdminUserListParams = {
  search?: string;
  plan?: string;
  status?: string;
  role?: string;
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
  const res = await fetch(`${API_URL}${path}`, {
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
  const res = await fetch(`${API_URL}/admin/plans/${slug}`, {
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

export async function listAdminUsers(
  params: AdminUserListParams = {}
): Promise<AdminUserListResult> {
  const q = new URLSearchParams();
  if (params.search) q.set("search", params.search);
  if (params.plan) q.set("plan", params.plan);
  if (params.status) q.set("status", params.status);
  if (params.role) q.set("role", params.role);
  if (params.page) q.set("page", String(params.page));
  if (params.per_page) q.set("per_page", String(params.per_page));
  const qs = q.toString();
  return adminFetch(`/admin/users${qs ? `?${qs}` : ""}`) as Promise<AdminUserListResult>;
}

export async function patchAdminUser(
  id: string,
  patch: {
    plan?: string;
    suspended?: boolean;
    tg_account_limit?: number;
    clear_tg_account_limit?: boolean;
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
