// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The interface tests of LabForge (tests/app) and the shell's conformance checks every application runs: `npm run test:app`.
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { readdirSync, rmSync } from "node:fs";
import { runShellChecks } from "forge-shell/checks";

// The shell's conformance checks, built in the package (forge-shell/checks), each run as its own process.
const shellFailed = await runShellChecks();
// LabForge's own tests: the .test.ts files bundled for Node, and the .test.mjs files as they are.
const ownTs = readdirSync("tests/app").filter((file) => file.endsWith(".test.ts"));
rmSync("build/tests/app", { recursive: true, force: true });
await build({ entryPoints: ownTs.map((file) => `tests/app/${file}`), bundle: true, platform: "node", format: "esm", outdir: "build/tests/app", outExtension: { ".js": ".mjs" }, logLevel: "error" });
const files = [
  ...readdirSync("tests/app").filter((file) => file.endsWith(".test.mjs")).map((file) => `tests/app/${file}`),
  ...ownTs.map((file) => `build/tests/app/${file.replace(/\.ts$/, ".mjs")}`),
];
const result = spawnSync(process.execPath, ["--test", ...files], { stdio: "inherit" });
if (shellFailed.length) console.error(`FAILED shell checks: ${shellFailed.join(", ")}`);
process.exit(shellFailed.length ? 1 : result.status ?? 1);
