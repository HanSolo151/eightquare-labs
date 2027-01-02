import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const prismaCli = join(root, "node_modules", "prisma", "build", "index.js");
const nextCli = join(root, "node_modules", "next", "dist", "bin", "next");
const prismaResult = spawnSync(process.execPath, [prismaCli, "generate"], {
  cwd: root,
  encoding: "utf8",
  maxBuffer: 10 * 1024 * 1024,
});
const prismaOutput = `${prismaResult.stdout ?? ""}${prismaResult.stderr ?? ""}`;
if (prismaOutput) process.stdout.write(prismaOutput);

if (prismaResult.error || prismaResult.status !== 0) {
  const lockedWindowsEngine = process.platform === "win32"
    && /EPERM: operation not permitted, rename .*query_engine-windows\.dll\.node/i.test(prismaOutput);
  const generatedClientExists = existsSync(join(root, "node_modules", ".prisma", "client", "index.js"));
  if (!lockedWindowsEngine || !generatedClientExists) {
    if (prismaResult.error) console.error(prismaResult.error);
    process.exit(prismaResult.status ?? 1);
  }
  console.warn("Prisma generation could not replace its locked Windows engine; building with the existing generated client.");
}

const nextResult = spawnSync(process.execPath, [nextCli, "build"], {
  cwd: root,
  stdio: "inherit",
  env: process.env,
});
if (nextResult.error) {
  console.error(nextResult.error);
  process.exit(1);
}
process.exit(nextResult.status ?? 1);
