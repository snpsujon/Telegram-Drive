/**
 * Runs `tauri build` with the local minisign key (v2/desktop/tauri-signing.key).
 * No password was set when the key was generated — do not set TAURI_SIGNING_PRIVATE_KEY_PASSWORD.
 */
import { spawnSync } from "child_process";
import { existsSync, readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const desktopRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const keyPath = join(desktopRoot, "tauri-signing.key");

if (!existsSync(keyPath)) {
  console.error(
    "Missing tauri-signing.key — generate with:\n  npx tauri signer generate -w tauri-signing.key"
  );
  process.exit(1);
}

const env = {
  ...process.env,
  TAURI_SIGNING_PRIVATE_KEY: readFileSync(keyPath, "utf8"),
};

const result = spawnSync("npx", ["tauri", "build"], {
  cwd: desktopRoot,
  env,
  stdio: "inherit",
  shell: true,
});

process.exit(result.status ?? 1);
