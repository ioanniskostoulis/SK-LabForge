// Licensed under the GNU General Public License v2 or later. See LICENSE.
import { readFileSync, mkdirSync, realpathSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { writeAppIdentity } from "forge-shell/scripts/app-identity";
import { buildForgeApp } from "forge-shell/scripts/build";

// The wordmark and icons are drawn by forge-shell from forge.config.json into build/identity.
const { logo } = writeAppIdentity();
const welcome = readFileSync("assets/welcome.tex", "utf8");
// The Stage's markup (the editor, its find tile, the PDF preview), which main.ts draws into the frame's Stage.
const center = readFileSync("public/center.html", "utf8");
await buildForgeApp({
  targets: [
    { entryPoints: ["source/app/main.ts"], outfile: "build/app/app.js", platform: "browser", format: "esm", define: { __LABFORGE_LOGO__: JSON.stringify(logo), __LABFORGE_WELCOME__: JSON.stringify(welcome), __LABFORGE_CENTER__: JSON.stringify(center) } },
    { entryPoints: ["source/desktop/main.ts"], outfile: "build/desktop/main.cjs", platform: "node", format: "cjs", external: ["electron"] },
    { entryPoints: ["source/desktop/preload.ts"], outfile: "build/desktop/preload.cjs", platform: "node", format: "cjs", external: ["electron"] },
    { entryPoints: ["source/engine/index.ts"], outfile: "build/engine/index.cjs", platform: "node", format: "cjs" },
  ],
  staticFiles: [["assets/templates/report/main.tex", "report-main.tex"], ["assets/templates/report/settings.tex", "report-settings.tex"], ["assets/templates/report/references.bib", "report-references.bib"], ["assets/framework/labforge.cls", "report-class.cls"], ["node_modules/pdfjs-dist/build/pdf.worker.min.mjs", "pdf.worker.min.mjs"], ["LICENSE", "LICENSE"], ["NOTICE.md", "NOTICE.md"], ["CHANGELOG.md", "CHANGELOG.md"]],
  releaseDirs: ["source", "public", "assets", "scripts", "documentation"],
  releaseFiles: ["VERSION", "README.md", "LICENSE", "NOTICE.md", "CHANGELOG.md", "package.json", "package-lock.json", "tsconfig.json", "forge.config.json"],
});
if (process.platform === "darwin") {
  mkdirSync("build/native", { recursive: true });
  const headers = join(dirname(dirname(realpathSync(process.execPath))), "include/node");
  execFileSync("clang", ["-bundle", "-undefined", "dynamic_lookup", `-I${headers}`, "scripts/mac-input-source.c", "-framework", "Carbon", "-o", "build/native/mac-input-source.node"], { stdio: "inherit" });
}
if (process.platform === "win32") {
  mkdirSync("build/native", { recursive: true });
  const electronVersion = JSON.parse(readFileSync("node_modules/electron/package.json", "utf8")).version;
  execFileSync(process.execPath, [resolve("node_modules/node-gyp/bin/node-gyp.js"), "rebuild", `--target=${electronVersion}`, `--arch=${process.arch}`, "--dist-url=https://electronjs.org/headers"],
    { cwd: "scripts/win-input-source", stdio: "inherit" });
  copyFileSync("scripts/win-input-source/build/Release/win-input-source.node", "build/native/win-input-source.node");
}
