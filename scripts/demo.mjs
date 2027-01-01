// Opens the whole app on sample games: no database, no Lichess login.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";

const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const child = spawn(process.execPath, [next, "dev", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, DEMO_LOGIN: "1", AUTH_SECRET: process.env.AUTH_SECRET || randomBytes(32).toString("hex") },
});
child.on("exit", (code) => process.exit(code ?? 0));
