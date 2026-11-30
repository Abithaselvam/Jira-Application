import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

function loadEnv() {
  const envPath = path.join(root, ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const key = m[1];
    const value = m[2].replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnv();

if (!process.env.MONGODB_URI) {
  console.error("MONGODB_URI is not configured in .env");
  process.exit(1);
}

const { runSync } = await import(pathToFileURL(path.join(root, "src/lib/sync.js")).href);
const incremental = process.argv.includes("--incremental");
console.log(`[jira-sync] starting ${incremental ? "incremental" : "full"} sync`);
try {
  const result = await runSync({ incremental });
  console.log("[jira-sync] done", result);
} catch (error) {
  console.error("[jira-sync] failed", error);
  process.exit(1);
}
