// `npm run dev:docker`: the panel on :4599 talking to the local backend (Docker DB).
// Reads .env.docker (git-ignored) into the environment, then starts `next dev`.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

if (existsSync(".env.docker")) {
  for (const line of readFileSync(".env.docker", "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match) process.env[match[1]] = match[2];
  }
} else {
  process.env.NEXT_PUBLIC_API_URL ??= "http://localhost:4555/api";
}
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-p", "4599"], { stdio: "inherit", env: process.env });
child.on("exit", (code) => process.exit(code ?? 0));
