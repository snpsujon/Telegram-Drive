import { invoke } from "@tauri-apps/api/core";

type PermissionResult = {
  authorized: boolean;
  requested?: boolean;
};

type TokenResult = {
  token?: string;
};

export async function requestPushPermission(): Promise<PermissionResult> {
  return invoke<PermissionResult>("plugin:push|requestPermission", { payload: {} });
}

export async function getPushToken(): Promise<string> {
  const result = await invoke<TokenResult>("plugin:push|getToken", { payload: {} });
  const token = result.token?.trim();
  if (!token) throw new Error("Firebase did not return a device token.");
  return token;
}

export async function deletePushToken(): Promise<void> {
  await invoke("plugin:push|deleteToken", { payload: {} });
}
