import { defaultWindowIcon } from "@tauri-apps/api/app";
import { Menu, MenuItem } from "@tauri-apps/api/menu";
import { CheckMenuItem } from "@tauri-apps/api/menu/checkMenuItem";
import { TrayIcon } from "@tauri-apps/api/tray";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { exit } from "@tauri-apps/plugin-process";
import { isTauri } from "./tauri-env";
import {
  isUploadPaused,
  registerTrayPauseSync,
  setUploadPaused,
} from "./upload-pause";

let trayInitPromise: Promise<void> | null = null;
let pauseMenuItem: CheckMenuItem | null = null;

async function showMainWindow(): Promise<void> {
  const win = getCurrentWindow();
  await win.show();
  await win.unminimize();
  await win.setFocus();
}

async function setupTray(): Promise<void> {
  const icon = await defaultWindowIcon();
  if (!icon) return;

  pauseMenuItem = await CheckMenuItem.new({
    id: "pause_uploads",
    text: "Pause uploads",
    checked: isUploadPaused(),
    action: async () => {
      const next = !isUploadPaused();
      await setUploadPaused(next);
      await pauseMenuItem?.setChecked(next);
    },
  });

  const openItem = await MenuItem.new({
    id: "open",
    text: "Open",
    action: () => {
      void showMainWindow();
    },
  });

  const quitItem = await MenuItem.new({
    id: "quit",
    text: "Quit",
    action: () => {
      void exit(0);
    },
  });

  const menu = await Menu.new({
    items: [openItem, pauseMenuItem, quitItem],
  });

  registerTrayPauseSync((paused) => {
    void pauseMenuItem?.setChecked(paused);
  });

  await TrayIcon.new({
    id: "main-tray",
    icon,
    menu,
    tooltip: "Telegram Drive",
    showMenuOnLeftClick: false,
  });
}

/** Install tray icon and menu (desktop only, once per session). */
export function initSystemTray(): Promise<void> {
  if (!isTauri()) return Promise.resolve();
  if (!trayInitPromise) {
    trayInitPromise = setupTray().catch((err) => {
      trayInitPromise = null;
      console.warn("System tray unavailable:", err);
    });
  }
  return trayInitPromise;
}
