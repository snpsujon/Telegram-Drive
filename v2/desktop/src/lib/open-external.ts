import { open } from "@tauri-apps/plugin-shell";
import { isTauri } from "./tauri-env";

export async function openInBrowser(url: string): Promise<void> {
  if (isTauri()) {
    await open(url);
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}
