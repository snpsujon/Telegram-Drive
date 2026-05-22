import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens,
  type AuthTokens,
  type AuthUser,
} from "./auth";
import type { DriveFile, DriveFolder } from "./types";

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "http://localhost:8080";

type ApiError = { error?: string; code?: string };

export class ApiRequestError extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

async function parseError(res: Response): Promise<never> {
  try {
    const data = (await res.json()) as ApiError;
    throw new ApiRequestError(data.error ?? res.statusText, data.code);
  } catch (e) {
    if (e instanceof ApiRequestError) throw e;
    throw new ApiRequestError(res.statusText);
  }
}

export async function apiFetch(
  path: string,
  init: RequestInit = {},
  retry = true
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (
    !headers.has("Content-Type") &&
    init.body &&
    !(init.body instanceof FormData)
  ) {
    headers.set("Content-Type", "application/json");
  }
  const access = getAccessToken();
  if (access) {
    headers.set("Authorization", `Bearer ${access}`);
  }

  const res = await fetch(`${API_URL}${path}`, { ...init, headers });

  const skipAuthRefresh =
    path === "/auth/refresh" ||
    path === "/auth/login" ||
    path === "/auth/register";
  if (res.status === 401 && retry && getRefreshToken() && !skipAuthRefresh) {
    const refreshed = await refreshTokens();
    if (refreshed) {
      return apiFetch(path, init, false);
    }
  }

  return res;
}

export async function refreshTokens(): Promise<boolean> {
  const refresh = getRefreshToken();
  if (!refresh) return false;

  const res = await fetch(`${API_URL}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refresh }),
  });

  if (!res.ok) {
    clearTokens();
    return false;
  }

  const tokens = (await res.json()) as AuthTokens;
  setTokens(tokens);
  return true;
}

export async function register(
  email: string,
  password: string
): Promise<AuthTokens> {
  const res = await fetch(`${API_URL}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) await parseError(res);
  const tokens = (await res.json()) as AuthTokens;
  setTokens(tokens);
  return tokens;
}

export async function login(email: string, password: string): Promise<AuthTokens> {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) await parseError(res);
  const tokens = (await res.json()) as AuthTokens;
  setTokens(tokens);
  return tokens;
}

export async function logout(): Promise<void> {
  const refresh = getRefreshToken();
  if (refresh) {
    await apiFetch("/auth/logout", {
      method: "POST",
      body: JSON.stringify({ refresh_token: refresh }),
    }).catch(() => {});
  }
  clearTokens();
}

export async function fetchMe(): Promise<AuthUser> {
  const res = await apiFetch("/auth/me");
  if (!res.ok) await parseError(res);
  return res.json() as Promise<AuthUser>;
}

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

export type BillingGateway = {
  id: string;
  display_name: string;
  provider: string;
  region: string;
  enabled: boolean;
  configured: boolean;
};

export async function listBillingPlans(): Promise<SubscriptionPlan[]> {
  const res = await fetch(`${API_URL}/billing/plans`, { cache: "no-store" });
  if (!res.ok) await parseError(res);
  const data = (await res.json()) as { plans: SubscriptionPlan[] };
  return data.plans ?? [];
}

export async function listBillingGateways(): Promise<BillingGateway[]> {
  const res = await fetch(`${API_URL}/billing/gateways`, { cache: "no-store" });
  if (!res.ok) await parseError(res);
  const data = (await res.json()) as { gateways: BillingGateway[] };
  return data.gateways ?? [];
}

export async function createBillingCheckout(
  gatewayId: string,
  plan: string,
  currency?: string
): Promise<{ checkout_url: string; checkout_id: string }> {
  const res = await apiFetch("/billing/checkout", {
    method: "POST",
    body: JSON.stringify({
      gateway_id: gatewayId,
      plan,
      ...(currency ? { currency } : {}),
    }),
  });
  if (!res.ok) await parseError(res);
  return res.json() as Promise<{ checkout_url: string; checkout_id: string }>;
}

export async function changeAccountPassword(
  currentPassword: string,
  newPassword: string
): Promise<AuthTokens> {
  const res = await apiFetch("/auth/change-password", {
    method: "POST",
    body: JSON.stringify({
      current_password: currentPassword,
      new_password: newPassword,
    }),
  });
  if (!res.ok) await parseError(res);
  const tokens = (await res.json()) as AuthTokens;
  setTokens(tokens);
  return tokens;
}

export type { DriveFile, DriveFolder } from "./types";

export type TelegramAccount = {
  id: string;
  label: string;
  phone?: string;
  api_id: number;
  status: "pending" | "linked" | "error";
  status_message?: string;
  created_at: string;
};

export type TelegramAccountsMeta = {
  accounts: TelegramAccount[];
  plan: string;
  account_limit: number;
  account_count: number;
};

export async function listTelegramAccounts(): Promise<TelegramAccountsMeta> {
  const res = await apiFetch("/tg-accounts");
  if (!res.ok) await parseError(res);
  const data = (await res.json()) as TelegramAccountsMeta;
  return {
    accounts: data.accounts ?? [],
    plan: data.plan ?? "free",
    account_limit: data.account_limit ?? 1,
    account_count: data.account_count ?? data.accounts?.length ?? 0,
  };
}

export type CreateTelegramAccountInput = {
  label: string;
  api_id: number;
  api_hash: string;
  phone?: string;
};

export async function createTelegramAccount(
  input: CreateTelegramAccountInput
): Promise<TelegramAccount> {
  const res = await apiFetch("/tg-accounts", {
    method: "POST",
    body: JSON.stringify(input),
  });
  if (!res.ok) await parseError(res);
  return res.json() as Promise<TelegramAccount>;
}

export async function deleteTelegramAccount(id: string): Promise<void> {
  const res = await apiFetch(`/tg-accounts/${id}`, { method: "DELETE" });
  if (!res.ok) await parseError(res);
}

export async function updateTelegramAccountLabel(
  id: string,
  label: string
): Promise<TelegramAccount> {
  const res = await apiFetch(`/tg-accounts/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ label }),
  });
  if (!res.ok) await parseError(res);
  return res.json() as Promise<TelegramAccount>;
}

export type LinkFlowResult = {
  success: boolean;
  next_step?: "code" | "password" | "linked";
  message?: string;
};

export async function linkRequestCode(
  accountId: string,
  phone: string
): Promise<LinkFlowResult> {
  const res = await apiFetch(`/tg-accounts/${accountId}/link/code`, {
    method: "POST",
    body: JSON.stringify({ phone }),
  });
  if (!res.ok) await parseError(res);
  return res.json() as Promise<LinkFlowResult>;
}

export async function linkSignIn(
  accountId: string,
  code: string
): Promise<LinkFlowResult> {
  const res = await apiFetch(`/tg-accounts/${accountId}/link/sign-in`, {
    method: "POST",
    body: JSON.stringify({ code }),
  });
  if (!res.ok) await parseError(res);
  return res.json() as Promise<LinkFlowResult>;
}

export async function listFolders(accountId: string): Promise<DriveFolder[]> {
  const res = await apiFetch(`/tg-accounts/${accountId}/folders`);
  if (!res.ok) await parseError(res);
  const data = (await res.json()) as { folders: DriveFolder[] };
  return data.folders ?? [];
}

export async function createDriveFolder(
  accountId: string,
  name: string
): Promise<DriveFolder> {
  const res = await apiFetch(`/tg-accounts/${accountId}/folders`, {
    method: "POST",
    body: JSON.stringify({ name }),
  });
  if (!res.ok) await parseError(res);
  return res.json() as Promise<DriveFolder>;
}

export async function listFiles(
  accountId: string,
  folderId: number | null
): Promise<DriveFile[]> {
  const q =
    folderId === null ? "" : `?folder_id=${encodeURIComponent(String(folderId))}`;
  const res = await apiFetch(`/tg-accounts/${accountId}/files${q}`);
  if (!res.ok) await parseError(res);
  const data = (await res.json()) as { files: DriveFile[] };
  return data.files ?? [];
}

function folderQuery(folderId: number | null): string {
  return folderId === null
    ? ""
    : `?folder_id=${encodeURIComponent(String(folderId))}`;
}

export async function uploadDriveFile(
  accountId: string,
  folderId: number | null,
  file: File,
  transferId: string
): Promise<void> {
  const form = new FormData();
  const storedName =
    typeof (file as File & { __tdStoredName?: string }).__tdStoredName === "string"
      ? (file as File & { __tdStoredName?: string }).__tdStoredName!
      : file.name;
  form.append("file", file, storedName);
  form.append("filename", storedName);
  form.append("transfer_id", transferId);
  if (folderId !== null) {
    form.append("folder_id", String(folderId));
  }
  const res = await apiFetch(`/tg-accounts/${accountId}/files`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) await parseError(res);
}

export function downloadDriveFileUrl(
  accountId: string,
  messageId: number,
  folderId: number | null,
  transferId: string
): string {
  const base = `/tg-accounts/${accountId}/files/${messageId}/download`;
  const params = new URLSearchParams({ transfer_id: transferId });
  if (folderId !== null) params.set("folder_id", String(folderId));
  return `${API_URL}${base}?${params}`;
}

export async function downloadDriveFile(
  accountId: string,
  messageId: number,
  folderId: number | null,
  transferId: string
): Promise<Blob> {
  const res = await apiFetch(
    `/tg-accounts/${accountId}/files/${messageId}/download?transfer_id=${encodeURIComponent(transferId)}${folderId !== null ? `&folder_id=${folderId}` : ""}`
  );
  if (!res.ok) await parseError(res);
  return res.blob();
}

export async function deleteDriveFile(
  accountId: string,
  messageId: number,
  folderId: number | null
): Promise<void> {
  const res = await apiFetch(
    `/tg-accounts/${accountId}/files/${messageId}${folderQuery(folderId)}`,
    { method: "DELETE" }
  );
  if (!res.ok) await parseError(res);
}

export async function linkPassword(
  accountId: string,
  password: string
): Promise<LinkFlowResult> {
  const res = await apiFetch(`/tg-accounts/${accountId}/link/password`, {
    method: "POST",
    body: JSON.stringify({ password }),
  });
  if (!res.ok) await parseError(res);
  return res.json() as Promise<LinkFlowResult>;
}
