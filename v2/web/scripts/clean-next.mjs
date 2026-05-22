import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";

const webRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const localDist = path.join(
  process.env.LOCALAPPDATA || os.tmpdir(),
  "telegram-drive-v2-web",
  ".next"
);

// Remove junction/symlink only; real cache lives in localDist.
if (fs.existsSync(path.join(webRoot, ".next"))) {
  fs.rmSync(path.join(webRoot, ".next"), { recursive: true, force: true });
  console.log("Removed", path.join(webRoot, ".next"));
}
if (fs.existsSync(localDist)) {
  fs.rmSync(localDist, { recursive: true, force: true });
  console.log("Removed", localDist);
}

const cache = path.join(webRoot, "node_modules", ".cache");
if (fs.existsSync(cache)) {
  fs.rmSync(cache, { recursive: true, force: true });
  console.log("Removed", cache);
}
