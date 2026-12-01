import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { initClientPlatform } from "./lib/init-client-platform";
import { isAndroid } from "./lib/platform";
import { applyApiUrlOverride } from "./lib/settings-store";
import { initSystemTray } from "./lib/system-tray";
import { ensureSessionHydrated } from "./lib/token-store";
import { SessionGate } from "./components/SessionGate";
import { hydrateUploadPaused } from "./lib/upload-pause";
import "./index.css";

initClientPlatform();

async function bootstrap() {
  await applyApiUrlOverride();
  await hydrateUploadPaused();
  if (!isAndroid()) {
    await initSystemTray();
  }
  await ensureSessionHydrated();

  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <SessionGate>
        <App />
      </SessionGate>
    </React.StrictMode>
  );
}

bootstrap().catch((err) => {
  console.error("Failed to start desktop app:", err);
});
