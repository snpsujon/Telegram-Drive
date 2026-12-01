import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens,
  type AuthTokens,
  type AuthUser,
} from "./auth";
import type { DriveFile, DriveFolder } from "./types";
import { getApiUrl } from "./api-url";
import { getClientHeader, isNativeAppClient } from "./platform";

export { getApiUrl, getServerApiUrl } from "./api-url";
export type { AuthTokens, AuthUser } from "./auth";

type ApiError = { error?: string; code?: string };

export class ApiRequestError extends Error {
  code?: string;
  retryAfterSec?: number;
  constructor(message: string, code?: string, retryAfterSec?: number) {
    super(message);
    this.code = code;
    this.retryAfterSec = retryAfterSec;
  }
}

/** Turns FLOOD_WAIT_N (or similar) into a readable message. */
export function formatTelegramError(message: string): string {
  const m = message.match(/FLOOD_WAIT_(\d+)/i);
  if (m) {
    const sec = parseInt(m[1], 10);
    if (Number.isFinite(sec) && sec > 0) {
      return `Telegram rate limit — wait ${sec} second${sec === 1 ? "" : "s"}, then try again.`;
    }
  }
  if (/flood|rate limit/i.test(message)) {
    return "Telegram rate limit — wait a moment and try again.";
  }
  return message;
}

async function parseError(res: Response): Promise<never> {
  try {
    const data = (await res.json()) as ApiError;
    const raw = data.error ?? res.statusText;
    let retryAfterSec: number | undefined;
    const hdr = res.headers.get("Retry-After");
    if (hdr) {
      const n = parseInt(hdr, 10);
      if (Number.isFinite(n) && n > 0) retryAfterSec = n;
    }
    if (retryAfterSec == null) {
      const m = raw.match(/FLOOD_WAIT_(\d+)/i);
      if (m) {
        const n = parseInt(m[1], 10);
        if (Number.isFinite(n) && n > 0) retryAfterSec = n;
      }
    }
    throw new ApiRequestError(
      formatTelegramError(raw),
      data.code,
      retryAfterSec
    );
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
  headers.set("X-Client", getClientHeader());
  const access = getAccessToken();
  if (access) {
    headers.set("Authorization", `Bearer ${access}`);
  }

  const res = await fetch(`${getApiUrl()}${path}`, {
    ...init,
    headers,
    // Native apps use Bearer tokens only; omit cookies to avoid CORS credential issues.
    credentials: isNativeAppClient() ? "omit" : init.credentials,
  });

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

  const res = await fetch(`${getApiUrl()}/auth/refresh`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Client": getClientHeader(),
    },
    credentials: isNativeAppClient() ? "omit" : undefined,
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

export type RegisterResult = {
  message?: string;
  email_verified?: boolean;
  access_token?: string;
  refresh_token?: string;
  expires_at?: string;
  token_type?: string;
};

export async function register(
  email: string,
  password: string,
  recaptchaToken?: string
): Promise<RegisterResult> {
  const res = await fetch(`${getApiUrl()}/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Client": getClientHeader(),
    },
    body: JSON.stringify({ email, password, recaptcha_token: recaptchaToken ?? "" }),
  });
  if (!res.ok) await parseError(res);
  const data = (await res.json()) as RegisterResult;
  if (data.access_token) {
    setTokens(data as AuthTokens);
  }
  return data;
}

export type LoginResult = AuthTokens & { totp_required?: boolean };

export function googleSignInUrl(opts?: {
  /** Native Tauri clients: redirects to tgdrive://auth/oauth-complete after Google. */
  client?: "desktop" | "android" | "web";
  /** Browser dev: API redirects here after Google (must match a running app origin). */
  returnTo?: string;
}): string {
  const base = `${getApiUrl()}/auth/google`;
  const params = new URLSearchParams();
  if (opts?.client === "desktop" || opts?.client === "android") {
    params.set("client", opts.client);
  }
  if (opts?.returnTo) {
    params.set("return_to", opts.returnTo);
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export async function fetchGoogleAuthEnabled(): Promise<boolean> {
  try {
    const res = await fetch(`${getApiUrl()}/auth/google/enabled`);
    if (!res.ok) return false;
    const data = (await res.json()) as { enabled?: boolean };
    return Boolean(data.enabled);
  } catch {
    return false;
  }
}

export async function login(
  email: string,
  password: string,
  totpCode?: string,
  recaptchaToken?: string
): Promise<LoginResult> {
  const res = await fetch(`${getApiUrl()}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Client": getClientHeader(),
    },
    body: JSON.stringify({
      email,
      password,
      totp_code: totpCode ?? "",
      recaptcha_token: recaptchaToken ?? "",
    }),
  });
  const data = (await res.json()) as LoginResult & { error?: string };
  if (res.status === 401 && data.totp_required) {
    return { ...data, totp_required: true };
  }
  if (!res.ok) throw new ApiRequestError(data.error ?? res.statusText);
  setTokens(data);
  return data;
}

export async function verifyEmailToken(token: string): Promise<{ verified: boolean; message: string }> {
  const res = await fetch(`${getApiUrl()}/auth/verify-email?token=${encodeURIComponent(token)}`);
  if (!res.ok) await parseError(res);
  return res.json() as Promise<{ verified: boolean; message: string }>;
}

export async function resendVerification(email: string): Promise<void> {
  const res = await fetch(`${getApiUrl()}/auth/resend-verification`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Client": getClientHeader() },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) await parseError(res);
}

export async function forgotPassword(email: string): Promise<void> {
  const res = await fetch(`${getApiUrl()}/auth/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Client": getClientHeader() },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) await parseError(res);
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const res = await fetch(`${getApiUrl()}/auth/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Client": getClientHeader() },
    body: JSON.stringify({ token, new_password: newPassword }),
  });
  if (!res.ok) await parseError(res);
}

export type UsageSummary = {
  plan: string;
  bytes_uploaded_month: number;
  bytes_downloaded_month: number;
  max_bandwidth_gb_month: number;
  max_telegram_accounts: number;
  usage_month: string;
};

export async function fetchUsage(): Promise<UsageSummary> {
  const res = await apiFetch("/me/usage");
  if (!res.ok) await parseError(res);
  return res.json() as Promise<UsageSummary>;
}

export type UserSession = {
  id: string;
  user_agent: string;
  ip_address: string;
  last_used_at: string;
  created_at: string;
};

export async function listSessions(): Promise<UserSession[]> {
  const data = (await apiFetch("/auth/sessions").then((r) => {
    if (!r.ok) return parseError(r);
    return r.json();
  })) as { sessions: UserSession[] };
  return data.sessions ?? [];
}

export async function revokeSession(id: string): Promise<void> {
  const res = await apiFetch(`/auth/sessions/${id}`, { method: "DELETE" });
  if (!res.ok && res.status !== 204) await parseError(res);
}

export async function searchDriveFiles(
  accountId: string,
  q: string
): Promise<DriveFile[]> {
  const res = await apiFetch(
    `/tg-accounts/${accountId}/search?${new URLSearchParams({ q })}`
  );
  if (!res.ok) await parseError(res);
  const data = (await res.json()) as { files: DriveFile[] };
  return data.files ?? [];
}

export async function moveDriveFiles(
  accountId: string,
  body: {
    message_ids: number[];
    source_folder_id?: number | null;
    target_folder_id?: number | null;
  }
): Promise<void> {
  const res = await apiFetch(`/tg-accounts/${accountId}/files/move`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!res.ok) await parseError(res);
}

export async function createShareLink(
  accountId: string,
  messageId: number,
  body: {
    folder_id?: number | null;
    file_name?: string;
    password?: string;
    expires_hours?: number;
    max_downloads?: number;
  }
): Promise<{ url: string; token: string }> {
  const res = await apiFetch(`/tg-accounts/${accountId}/files/${messageId}/share`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!res.ok) await parseError(res);
  return res.json() as Promise<{ url: string; token: string }>;
}

function normalizeShareLink(raw: Record<string, unknown>): ShareLinkRow {
  const id = raw.id ?? raw.ID;
  const accountId = raw.telegram_account_id ?? raw.TelegramAccountID;
  return {
    id: typeof id === "string" ? id : id != null ? String(id) : "",
    telegram_account_id:
      typeof accountId === "string" ? accountId : accountId != null ? String(accountId) : "",
    message_id: Number(raw.message_id ?? raw.MessageID ?? 0),
    file_name: String(raw.file_name ?? raw.FileName ?? ""),
    download_count: Number(raw.download_count ?? raw.DownloadCount ?? 0),
    expires_at: (raw.expires_at ?? raw.ExpiresAt) as string | null | undefined,
  };
}

export async function listShareLinks(): Promise<ShareLinkRow[]> {
  const res = await apiFetch("/shares");
  if (!res.ok) await parseError(res);
  const data = (await res.json()) as { shares?: Record<string, unknown>[] };
  return (data.shares ?? []).map(normalizeShareLink).filter((s) => s.id !== "");
}

export async function deleteShareLink(shareId: string): Promise<void> {
  const res = await apiFetch(`/shares/${shareId}`, { method: "DELETE" });
  if (!res.ok && res.status !== 204) await parseError(res);
}

export type ShareLinkRow = {
  id: string;
  telegram_account_id: string;
  message_id: number;
  file_name: string;
  download_count: number;
  expires_at?: string | null;
};

export type HubDashboard = {
  usage: UsageSummary;
  accounts_total: number;
  accounts_linked: number;
  account_limit: number;
  recent_files: RecentFileRow[];
  recent_transfers: TransferLogRow[];
};

export type RecentFileRow = {
  id: string;
  telegram_account_id: string;
  account_label?: string;
  message_id: number;
  folder_id?: number | null;
  file_name: string;
  mime_type: string;
  size: number;
  accessed_at: string;
};

export type TransferLogRow = {
  id: string;
  telegram_account_id?: string;
  kind: string;
  file_name: string;
  bytes: number;
  status: string;
  created_at: string;
};

export type HubSearchHit = {
  account_id: string;
  account_label: string;
  file: DriveFile;
};

export async function fetchHubDashboard(): Promise<HubDashboard> {
  const res = await apiFetch("/me/hub/dashboard");
  if (!res.ok) await parseError(res);
  return res.json() as Promise<HubDashboard>;
}

export async function fetchHubTransfers(limit = 15): Promise<TransferLogRow[]> {
  const res = await apiFetch(
    `/me/hub/transfers?${new URLSearchParams({ limit: String(limit) })}`
  );
  if (!res.ok) await parseError(res);
  const data = (await res.json()) as { transfers?: TransferLogRow[] };
  return data.transfers ?? [];
}

export async function hubSearch(q: string): Promise<HubSearchHit[]> {
  const res = await apiFetch(`/me/hub/search?${new URLSearchParams({ q })}`);
  if (!res.ok) await parseError(res);
  const data = (await res.json()) as { results: HubSearchHit[] };
  return data.results ?? [];
}

export type PushStatus = {
  configured: boolean;
  registered: boolean;
};

export async function fetchPushStatus(): Promise<PushStatus> {
  const res = await apiFetch("/me/push/");
  if (!res.ok) await parseError(res);
  return res.json() as Promise<PushStatus>;
}

export async function registerPushDevice(token: string): Promise<void> {
  const res = await apiFetch("/me/push/devices", {
    method: "POST",
    body: JSON.stringify({ token, platform: "android" }),
  });
  if (!res.ok) await parseError(res);
}

export async function unregisterPushDevice(token: string): Promise<void> {
  const res = await apiFetch("/me/push/devices", {
    method: "DELETE",
    body: JSON.stringify({ token }),
  });
  if (!res.ok) await parseError(res);
}

export async function relinkTelegramAccount(accountId: string): Promise<void> {
  const res = await apiFetch(`/tg-accounts/${accountId}/link/relink`, { method: "POST" });
  if (!res.ok) await parseError(res);
}

export type TeamRow = {
  id: string;
  name: string;
  role: string;
};

export async function listTeams(): Promise<TeamRow[]> {
  const res = await apiFetch("/teams");
  if (!res.ok) await parseError(res);
  const data = (await res.json()) as { teams: TeamRow[] };
  return data.teams ?? [];
}

export async function createTeam(name: string): Promise<TeamRow> {
  const res = await apiFetch("/teams", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
  if (!res.ok) await parseError(res);
  return res.json() as Promise<TeamRow>;
}

export async function inviteTeamMember(teamId: string, email: string): Promise<void> {
  const res = await apiFetch(`/teams/${teamId}/invite`, {
    method: "POST",
    body: JSON.stringify({ email }),
  });
  if (!res.ok) await parseError(res);
}

export async function fetchPublicShareInfo(token: string): Promise<{
  file_name: string;
  requires_password: boolean;
  expires_at?: string | null;
}> {
  const res = await fetch(`${getApiUrl()}/share/${encodeURIComponent(token)}`, { cache: "no-store" });
  if (!res.ok) await parseError(res);
  return res.json() as Promise<{
    file_name: string;
    requires_password: boolean;
    expires_at?: string | null;
  }>;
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
  const res = await fetch(`${getApiUrl()}/billing/plans`, { cache: "no-store" });
  if (!res.ok) await parseError(res);
  const data = (await res.json()) as { plans: SubscriptionPlan[] };
  return data.plans ?? [];
}

export async function listBillingGateways(): Promise<BillingGateway[]> {
  const res = await fetch(`${getApiUrl()}/billing/gateways`, { cache: "no-store" });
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

export async function deleteDriveFolder(accountId: string, folderId: number): Promise<void> {
  const res = await apiFetch(`/tg-accounts/${accountId}/folders/${folderId}`, {
    method: "DELETE",
  });
  if (!res.ok && res.status !== 204) await parseError(res);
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

export function uploadDriveFilesUrl(accountId: string): string {
  return `${getApiUrl()}/tg-accounts/${accountId}/files`;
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
  return `${getApiUrl()}${base}?${params}`;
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
