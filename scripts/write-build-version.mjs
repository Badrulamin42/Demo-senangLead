import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const version = {
  version: process.env.NEXT_PUBLIC_APP_VERSION || process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now()),
  builtAt: new Date().toISOString()
};

mkdirSync(join(root, "public"), { recursive: true });
writeFileSync(join(root, "public", "build-version.json"), `${JSON.stringify(version, null, 2)}\n`);
