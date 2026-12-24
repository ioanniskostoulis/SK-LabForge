// Licensed under the GNU General Public License v2 or later. See LICENSE.
// A report in a synced folder (OneDrive, iCloud Drive, Dropbox, Google Drive) builds in a copy in its scratch folder:
// which folders count as synced, how the copy follows the report, the sweep of scratch folders left behind, and a report
// built in a folder named OneDrive, whose own folder then holds main.pdf and nothing else of the build.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { temporaryFolder } from "./temporary-folder.mjs";

const require = createRequire(import.meta.url);
const { buildCopyFolder, buildProjectPdf, closeProjectArchive, isSyncedFolder, isWriteTrouble, mirrorReport, pdfAt, sourceAt, sweepWorkingFolders, syncTexFolder } = require("../../build/engine/index.cjs");
const texbin = ["/Library/TeX/texbin", "/opt/homebrew/bin", "/usr/local/bin"].find(dir => existsSync(join(dir, "latexmk")));
const env = { ...process.env, ...(texbin ? { PATH: `${texbin}${delimiter}${process.env.PATH ?? ""}` } : {}) };
const installed = !spawnSync("latexmk", ["-v"], { env }).error && !spawnSync("xelatex", ["--version"], { env }).error && !spawnSync("synctex", ["help"], { env }).error;

test("folders a sync client keeps count as synced, others do not", () => {
  const home = "/Users/ada", none = {};
  assert.ok(isSyncedFolder("/Users/ada/Library/CloudStorage/OneDrive-Personal/Lab/Report.lfg", none, home), "macOS File Provider (OneDrive, Dropbox, Google Drive)");
  assert.ok(isSyncedFolder("/Users/ada/Library/Mobile Documents/com~apple~CloudDocs/Report.lfg", none, home), "iCloud Drive");
  assert.ok(isSyncedFolder("/Users/ada/Dropbox/Report.lfg", none, home));
  assert.ok(isSyncedFolder("/Users/ada/OneDrive - University/Report.lfg", none, home), "a OneDrive for work or school folder");
  assert.ok(isSyncedFolder("/data/ada/Lab/Report.lfg", { OneDrive: "/data/ada/Lab" }, home), "OneDrive's own folder, from its environment variable");
  assert.ok(!isSyncedFolder("/Users/ada/Documents/Report.lfg", none, home));
  assert.ok(!isSyncedFolder("/Users/ada/Documents/OneDrive notes/Report.lfg", none, home), "only a folder named as the client is");
  assert.ok(!isSyncedFolder("/data/ada/Labs/Report.lfg", { OneDrive: "/data/ada/Lab" }, home), "a folder beside OneDrive's is not inside it");
});

test("a build that could not write in the report's folder is told apart from a TeX error", () => {
  assert.ok(isWriteTrouble("! I can't write on file `main.aux'."));
  assert.ok(isWriteTrouble("Error: EBUSY: resource busy or locked, open 'main.pdf'"));
  assert.ok(!isWriteTrouble("./main.tex:12: Undefined control sequence."));
});

test("the copy follows the report: new and changed files in, removed ones out, the build's own files kept", () => {
  const root = temporaryFolder("labforge-mirror-root-"), copy = join(temporaryFolder("labforge-mirror-copy-"), "build");
  mkdirSync(join(root, "tables"));
  mkdirSync(join(root, ".build"));
  writeFileSync(join(root, "main.tex"), "one");
  writeFileSync(join(root, "tables", "a.tex"), "a");
  writeFileSync(join(root, "tables", "b.tex"), "b");
  writeFileSync(join(root, "main.pdf"), "the report's PDF");
  writeFileSync(join(root, ".build", "main.aux"), "the report's own intermediates");
  writeFileSync(join(root, "desktop.ini"), "package mark");
  mirrorReport(root, copy);
  assert.deepEqual(readdirSync(copy).sort(), ["main.tex", "tables"], "outputs, intermediates and package marks stay out");
  assert.deepEqual(readdirSync(join(copy, "tables")).sort(), ["a.tex", "b.tex"]);

  mkdirSync(join(copy, ".build"));
  writeFileSync(join(copy, ".build", "main.aux"), "kept for the next build");
  writeFileSync(join(copy, "main.pdf"), "last built");
  writeFileSync(join(root, "main.tex"), "two, longer");
  rmSync(join(root, "tables", "b.tex"));
  mirrorReport(root, copy);
  assert.equal(readFileSync(join(copy, "main.tex"), "utf8"), "two, longer");
  assert.deepEqual(readdirSync(join(copy, "tables")), ["a.tex"], "a file removed from the report goes from the copy");
  assert.equal(readFileSync(join(copy, ".build", "main.aux"), "utf8"), "kept for the next build");
  assert.equal(readFileSync(join(copy, "main.pdf"), "utf8"), "last built");
});

test("the start sweeps scratch folders left behind and keeps recent ones", () => {
  const folder = temporaryFolder("labforge-sweep-");
  for (const name of ["labforge-project-old", "labforge-project-new", "other-old"]) mkdirSync(join(folder, name));
  const now = Date.now(), old = new Date(now - 60 * 60_000);
  utimesSync(join(folder, "labforge-project-old"), old, old);
  utimesSync(join(folder, "other-old"), old, old);
  assert.deepEqual(sweepWorkingFolders(10 * 60_000, folder, now), [join(folder, "labforge-project-old")]);
  assert.deepEqual(readdirSync(folder).sort(), ["labforge-project-new", "other-old"]);
});

test("a report in a synced folder builds in its copy and links its lines back", { timeout: 300_000 }, async t => {
  if (!installed) return t.skip("XeLaTeX, latexmk and synctex are not installed");
  const root = join(temporaryFolder("labforge-synced-"), "OneDrive", "Report.lfg"), temporary = temporaryFolder("labforge-synced-tmp-");
  mkdirSync(join(root, "tables"), { recursive: true });
  cpSync("assets/framework/labforge.cls", join(root, ".labforge.cls"));
  cpSync("assets/templates/report/settings.tex", join(root, ".settings.tex"));
  writeFileSync(join(root, ".latexmkrc"), "# LabForge build settings, read by latexmk.\n$pdf_mode = 5;\n$aux_dir = '.build';\n$out_dir = '.';\n");
  writeFileSync(join(root, "tables", "values.tex"), "\\begin{labtable}{l r}\n    \\tablehead{Name & Value}\n    Alpha & 1 \\\\\n\\end{labtable}\n");
  writeFileSync(join(root, "main.tex"), ["\\documentclass[language=english]{.labforge}", "\\begin{document}", "\\mysection{First}",
    "A first paragraph of words.", "", "A second paragraph on line six.", "\\mytable[caption={Values.}]{values.tex}", "\\end{document}", ""].join("\n"));
  const project = { archive: root, root, temporary };
  const saved = process.env.PATH; process.env.PATH = env.PATH;
  try {
    const result = await buildProjectPdf(project, "xelatex");
    assert.ok(result.success, result.summary);
    assert.ok(existsSync(join(root, "main.pdf")), "main.pdf comes back into the report");
    assert.ok(!existsSync(join(root, ".build")) && !existsSync(join(root, "main.synctex.gz")), "the build writes nothing else in the report");
    assert.equal(syncTexFolder(root, temporary), buildCopyFolder(temporary));

    const links = syncTexFolder(root, temporary);
    const place = await pdfAt(links, "main.tex", 6);
    assert.ok(place.length, "line 6 has a place in the PDF");
    assert.deepEqual(await sourceAt(links, place[0].page, place[0].left + 20, place[0].top + place[0].height / 2), { file: "main.tex", line: 6 });

    writeFileSync(join(root, "main.tex"), readFileSync(join(root, "main.tex"), "utf8").replace("\\end{document}", "\\undefinedcommand\n\\end{document}"));
    const failed = await buildProjectPdf(project, "xelatex");
    assert.ok(!failed.success && failed.stale, "a failed build keeps the last good PDF");
    assert.ok(failed.issues.some(issue => issue.file === "main.tex"), "its errors name the report's own file");
    assert.ok(!failed.diagnostics.join("\n").includes(temporary), "and not the copy's path");

    closeProjectArchive(project);
    assert.ok(!existsSync(temporary), "closing the report removes the copy");
  } finally { process.env.PATH = saved; }
});
