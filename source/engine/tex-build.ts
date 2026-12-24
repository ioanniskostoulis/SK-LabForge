// Licensed under the GNU General Public License v2 or later. See LICENSE.
import * as fs from "node:fs";
import * as path from "node:path";
import { spawn } from "node:child_process";
import { usesLabForgeClass, writeFileIndex, type ProjectArchive, type ProjectBuilder } from "./project-archive";
import { buildFailureSummary, locateWarnings, parseBuildDiagnostics, type BuildDiagnostic } from "./tex-diagnostics";
import { buildCopyFolder, isSyncedFolder, isWriteTrouble, mirrorReport } from "./build-folder";

export type TexBuildResult = { success: boolean; hasPdf: boolean; stale: boolean; summary: string; diagnostics: string[]; issues: BuildDiagnostic[]; cancelled?: boolean };

function diagnosticsFrom(output: string): string[] {
  const found: string[] = [];
  for (const raw of output.split(/\r?\n/)) {
    const line = raw.trim();
    if (/^!\s|^\.\/?[^:]+\.tex:\d+:|^(?:LaTeX|Package .+|Overfull|Underfull).*Warning:|^Latexmk:.*(?:error|failure)/i.test(line)) {
      if (line && !found.includes(line)) found.push(line);
    }
  }
  return found.slice(0, 20);
}

export { diagnosticsFrom };

/** Runs latexmk on one file in a folder; `error` is set when latexmk could not run or timed out. */
/** Stops latexmk and the TeX run it started, which is a child of its own. */
function stopTree(child: ReturnType<typeof spawn>): void {
  if (child.pid === undefined) return;
  if (process.platform === "win32") { spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true }); return; }
  try { process.kill(-child.pid, "SIGTERM"); } catch { child.kill(); }
}

/** Folders searched for TeX tools besides PATH: a GUI app on macOS does not inherit the shell's PATH. */
export function texSearchDirs(platform: string = process.platform): string[] {
  return platform === "darwin" ? ["/Library/TeX/texbin", "/opt/homebrew/bin", "/usr/local/bin"] : [];
}

/** The folder holding `tool` among the search folders, or null when only PATH (or nothing) can provide it. */
export function findTexDir(tool: string, exists: (file: string) => boolean = fs.existsSync, dirs: string[] = texSearchDirs()): string | null {
  return dirs.find(dir => exists(path.join(dir, tool))) ?? null;
}

/** The folders a report's .latexmkrc sets. A plain LaTeX project has no such file from LabForge, so its build gets them on the command line. */
const plainFolders = ["-auxdir=.build", "-outdir=."];

/** With `synctex`, TeX also writes the links between PDF and source that the PDF tile uses to jump to a line. */
export async function runLatexmk(cwd: string, builder: ProjectBuilder, file: string, onOutput: (output: string) => void = () => {}, timeout = 120_000, signal?: AbortSignal, synctex = false, folders: readonly string[] = []): Promise<{ code: number | null; error: string | null; output: string; cancelled: boolean }> {
  const texDir = findTexDir("latexmk");
  const command = texDir ? path.join(texDir, "latexmk") : process.platform === "win32" ? "latexmk.exe" : "latexmk";
  const env = { ...process.env, ...(texDir ? { PATH: `${texDir}${path.delimiter}${process.env.PATH || ""}` } : {}) };
  return new Promise(resolve => {
    const child = spawn(command, [builder === "pdflatex" ? "-pdf" : `-${builder}`, ...(synctex ? ["-synctex=1"] : []), ...folders, "-interaction=nonstopmode", "-file-line-error", "-halt-on-error", file],
      { cwd, windowsHide: true, shell: false, env, detached: process.platform !== "win32" });
    let output = "";
    let error: string | null = null;
    let cancelled = false;
    const cancel = () => { cancelled = true; stopTree(child); };
    if (signal?.aborted) cancel(); else signal?.addEventListener("abort", cancel, { once: true });
    const receive = (chunk: Buffer) => { const text = chunk.toString("utf8"); output += text; onOutput(text); };
    child.stdout.on("data", receive);
    child.stderr.on("data", receive);
    child.on("error", cause => { error = cause.message.includes("ENOENT") ? `latexmk was not found. Install a TeX distribution with ${builder} and latexmk.` : cause.message; });
    const timer = setTimeout(() => { error = `The build timed out after ${Math.round(timeout / 1000)} s.`; stopTree(child); }, timeout);
    child.on("close", code => { clearTimeout(timer); signal?.removeEventListener("abort", cancel); resolve({ code, error, output, cancelled }); });
  });
}

/**
 * Builds main.pdf. A report in a synced folder (build-folder.ts) builds in a copy in its scratch folder, and only main.pdf
 * comes back; so does one whose own folder would not let TeX write, from then on while it is open.
 */
export async function buildProjectPdf(project: ProjectArchive, builder: ProjectBuilder, onOutput: (output: string) => void = () => {}, signal?: AbortSignal): Promise<TexBuildResult> {
  // Bare names of files in subfolders: the class reads this index, so it is written before every build.
  if (usesLabForgeClass(project)) writeFileIndex(project);
  const shown = ({ output: _output, ...result }: TexBuildResult & { output: string }): TexBuildResult => result;
  if (project.buildAside || isSyncedFolder(project.root)) return shown(await buildIn(project, builder, onOutput, signal, true));
  const inPlace = await buildIn(project, builder, onOutput, signal, false);
  if (inPlace.success || inPlace.cancelled || !isWriteTrouble(inPlace.output)) return shown(inPlace);
  project.buildAside = true;
  return shown(await buildIn(project, builder, onOutput, signal, true));
}

async function buildIn(project: ProjectArchive, builder: ProjectBuilder, onOutput: (output: string) => void, signal: AbortSignal | undefined, aside: boolean): Promise<TexBuildResult & { output: string }> {
  const folder = aside ? buildCopyFolder(project.temporary) : project.root;
  const pdf = path.join(project.root, "main.pdf"), built = path.join(folder, "main.pdf");
  const previous = path.join(project.temporary, "last-good.pdf");
  const hadPdf = fs.existsSync(pdf);
  if (aside) mirrorReport(project.root, folder);
  else if (hadPdf) fs.copyFileSync(pdf, previous);
  else fs.rmSync(previous, { force: true });

  const run = await runLatexmk(folder, builder, "main.tex", onOutput, 120_000, signal, true, usesLabForgeClass(project) ? [] : plainFolders);
  const { code, cancelled } = run;
  let { error } = run;
  let success = !cancelled && !error && code === 0 && fs.existsSync(built);
  // A run stopped half way leaves truncated intermediates that make the next build fail, so the next one starts clean.
  if (cancelled) fs.rmSync(path.join(folder, ".build"), { recursive: true, force: true });
  if (aside) {
    // The report keeps its last good PDF until this one is whole; a failed PDF in the copy is not reused.
    if (success) {
      try { fs.copyFileSync(built, pdf); }
      catch (cause) { success = false; error = `The PDF was built but could not be written to the report: ${(cause as Error).message}`; }
    } else fs.rmSync(built, { force: true });
  } else if (!success) {
    if (hadPdf && fs.existsSync(previous)) fs.copyFileSync(previous, pdf);
    else fs.rmSync(pdf, { force: true });
  }
  // TeX names files by the folder it ran in; in the copy, those are the report's own files.
  const ownPaths = (text: string) => aside ? [fs.realpathSync.native(folder), folder].reduce((all, from) => all.split(from).join(project.root), text) : text;
  const output = ownPaths(run.output);
  let log = "";
  try { log = ownPaths(fs.readFileSync(path.join(folder, ".build", "main.log"), "utf8")); } catch { /* No log when TeX did not start. */ }
  const issues = cancelled ? [] : locateWarnings(parseBuildDiagnostics(output), log, output);
  const diagnostics = issues.map(issue => `${issue.file && issue.line ? `${issue.file}:${issue.line}: ` : ""}${issue.message}`);
  const summary = success ? "PDF built." : cancelled ? "Build cancelled." : error ?? buildFailureSummary(issues, code);
  return { success, hasPdf: fs.existsSync(pdf), stale: !success && hadPdf, summary, diagnostics, issues, output, ...(cancelled ? { cancelled: true } : {}) };
}
