import { execSync } from "child_process";

if (process.platform !== "win32") {
  process.exit(0);
}

try {
  const out = execSync(
    'powershell -NoProfile -Command "(Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique) -join \',\'"',
    { encoding: "utf8" }
  ).trim();
  if (!out) {
    process.exit(0);
  }
  for (const id of out.split(",").map((s) => s.trim()).filter(Boolean)) {
    if (id === "0") continue;
    console.warn(`Port 3000 in use (PID ${id}) — stopping so Next dev can bind correctly.`);
    execSync(`taskkill /PID ${id} /F`, { stdio: "ignore" });
  }
} catch {
  /* port free */
}
