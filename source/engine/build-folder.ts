// Licensed under the GNU General Public License v2 or later. See LICENSE.
// Where a report builds. A report kept in a folder that a sync client watches (OneDrive, iCloud Drive, Dropbox, Google
// Drive) builds in a copy in its own scratch folder instead: the client locks, uploads or swaps TeX's intermediates while
// latexmk writes them, and the build breaks. Only main.pdf goes back into the report. The copy, with its .build folder and
// SyncTeX links, is kept while the report is open, so the next build only copies what changed, and it goes when the
// report closes (closeProjectArchive). A crash leaves it behind, and the next start sweeps it (sweepWorkingFolders).
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { isPackageMark } from "./archive";

/** The folders a sync client names after itself, wherever the user put them. */
const syncedFolderName = /^(?:onedrive(?: - .+)?|dropbox(?: \(.+\))?|google ?drive|my drive|icloud ?drive|icloud drive \(archive\)|pcloud ?drive|sync)$/i;

/** Whether `folder` lies in a folder a sync client keeps: OneDrive's own folders (from its environment variables on
 * Windows), the File Provider folders of macOS (OneDrive, Dropbox, Google Drive, iCloud Drive), or a folder named after
 * a sync client. */
export function isSyncedFolder(folder: string, env: Record<string, string | undefined> = process.env, home: string = os.homedir()): boolean {
  const full = path.resolve(folder);
  const under = (base: string | undefined) => !!base && (full === path.resolve(base) || full.startsWith(path.resolve(base) + path.sep));
  if ([env.OneDrive, env.OneDriveCommercial, env.OneDriveConsumer].some(under)) return true;
  if (under(path.join(home, "Library", "CloudStorage")) || under(path.join(home, "Library", "Mobile Documents"))) return true;
  return full.split(/[\\/]/).some(part => syncedFolderName.test(part));
}

/** What a build that ran in the report's own folder printed when the folder would not let TeX write: a sync client (or
 * a network drive) holding a file. The build then runs again in the copy, and keeps doing so while the report is open. */
export function isWriteTrouble(output: string): boolean {
  return /I can't write on file|Permission denied|EBUSY|EPERM|resource busy|being used by another process|Operation not permitted/i.test(output);
}

/** The build's own files at the root of the copy: kept there between builds, never copied from the report. */
const buildOutputs = new Set(["main.pdf", "main.synctex.gz", "main.synctex", ".build"]);

/** The copy a report builds in when its folder is synced: inside the report's scratch folder. */
export function buildCopyFolder(temporary: string): string { return path.join(temporary, "build"); }

/**
 * Brings the copy up to date with the report: new and changed files are copied (a file whose size and time match is
 * left alone), and files the report no longer has are removed. Links, package marks and Finder's .DS_Store are left out,
 * as in the report file.
 */
export function mirrorReport(root: string, copy: string): void {
  const visit = (relative: string) => {
    const from = path.join(root, relative), to = path.join(copy, relative);
    fs.mkdirSync(to, { recursive: true });
    const kept = new Set<string>();
    for (const item of fs.readdirSync(from, { withFileTypes: true })) {
      const inner = relative ? `${relative}/${item.name}` : item.name;
      if ((!relative && buildOutputs.has(item.name)) || item.name === ".DS_Store" || item.isSymbolicLink() || isPackageMark(inner)) continue;
      const source = path.join(from, item.name), target = path.join(to, item.name);
      let existing: fs.Stats | null = null;
      try { existing = fs.statSync(target); } catch { /* Not copied yet. */ }
      if (item.isDirectory()) {
        if (existing && !existing.isDirectory()) fs.rmSync(target, { force: true });
        kept.add(item.name);
        visit(inner);
      } else if (item.isFile()) {
        if (existing?.isDirectory()) { fs.rmSync(target, { recursive: true, force: true }); existing = null; }
        const stat = fs.statSync(source);
        if (!existing || existing.size !== stat.size || Math.trunc(existing.mtimeMs) !== Math.trunc(stat.mtimeMs)) {
          fs.copyFileSync(source, target);
          fs.utimesSync(target, stat.atime, stat.mtime);
        }
        kept.add(item.name);
      }
    }
    for (const name of fs.readdirSync(to)) {
      if (!kept.has(name) && !(!relative && buildOutputs.has(name))) fs.rmSync(path.join(to, name), { recursive: true, force: true });
    }
  };
  visit("");
}

/** The folder whose main.pdf and SyncTeX file the last build wrote: the copy when the report built there, else the report. */
export function syncTexFolder(root: string, temporary: string): string {
  const copy = buildCopyFolder(temporary);
  return fs.existsSync(path.join(copy, "main.synctex.gz")) || fs.existsSync(path.join(copy, "main.synctex")) ? copy : root;
}

/** The prefix of every report's scratch folder (project-archive's workingDirectory). */
export const workingFolderPrefix = "labforge-project-";

/** Removes the scratch folders a LabForge that stopped without closing its reports left behind. Run once at start: one
 * LabForge runs at a time, so a folder older than `age` belongs to none of the reports open now. */
export function sweepWorkingFolders(age = 10 * 60_000, folder: string = os.tmpdir(), now = Date.now()): string[] {
  const removed: string[] = [];
  let names: string[] = [];
  try { names = fs.readdirSync(folder); } catch { return removed; }
  for (const name of names) {
    if (!name.startsWith(workingFolderPrefix)) continue;
    const full = path.join(folder, name);
    try {
      if (now - fs.statSync(full).mtimeMs < age) continue;
      fs.rmSync(full, { recursive: true, force: true });
      removed.push(full);
    } catch { /* In use or already gone: left for the next start. */ }
  }
  return removed;
}
