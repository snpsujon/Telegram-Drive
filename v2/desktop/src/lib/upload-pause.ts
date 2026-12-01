import {
  loadUploadPausedFromStore,
  saveUploadPausedToStore,
} from "./settings-store";

let paused = false;
const listeners = new Set<() => void>();
let traySync: ((paused: boolean) => void) | null = null;

/** Called by system tray setup to keep menu checkbox in sync with Settings. */
export function registerTrayPauseSync(fn: (paused: boolean) => void): void {
  traySync = fn;
}

export function isUploadPaused(): boolean {
  return paused;
}

export async function hydrateUploadPaused(): Promise<boolean> {
  paused = await loadUploadPausedFromStore();
  listeners.forEach((l) => l());
  return paused;
}

export async function setUploadPaused(value: boolean): Promise<void> {
  paused = value;
  await saveUploadPausedToStore(value);
  traySync?.(value);
  listeners.forEach((l) => l());
}

export function subscribeUploadPause(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
