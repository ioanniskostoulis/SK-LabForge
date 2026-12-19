// Licensed under the GNU General Public License v2 or later. See LICENSE.
// Bare file names for figures, plots and tables: `\myfigure{photo.png}` finds graphics/setup/photo.png. LaTeX cannot list
// folders, so LabForge writes `.labforge-files.tex` before every build and preview; the class looks a name up there when it
// is written without a folder. No Node imports: the editor uses the same rules to suggest and check names.

/** The generated index at the project's root. Hidden, rebuilt before each build, never saved in the report file. */
export const fileIndexName = ".labforge-files.tex";

export type FileKind = "figure" | "plot" | "table";
export const fileFolders: Record<FileKind, string> = { figure: "graphics", plot: "plots", table: "tables" };
export const imageExtensions = /\.(?:png|jpe?g|pdf|svg|eps|gif|tiff?|webp)$/i;

/** A name the class can look up: single spaces are fine, a comma, brace or other character TeX treats specially is not. */
const plainName = /^(?! )(?!.*(?: $|  ))[A-Za-z0-9_.\-+@=\/() \u0080-￿]+$/;

const accepts = (kind: FileKind, name: string) => kind === "figure" ? imageExtensions.test(name) : name.toLowerCase().endsWith(".tex");
const withoutExtension = (name: string) => name.replace(/\.[^./]+$/, "");

/** The files of a kind, written relative to its folder: hidden files and folders are left out. */
export function folderFiles(kind: FileKind, projectFiles: readonly string[]): string[] {
  const folder = `${fileFolders[kind]}/`;
  return projectFiles.filter(path => path.startsWith(folder) && !path.split("/").some(part => part.startsWith(".")) && accepts(kind, path))
    .map(path => path.slice(folder.length)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/** Every way a file can be written in full, with or without its extension: `setup/photo.png` and `setup/photo`. */
function writtenForms(file: string): string[] { return [file, withoutExtension(file)]; }

export interface FolderIndex {
  /** Bare name (as written, with or without the extension) to the paths it can mean, sorted. Root files are not here: they win. Nor are names the class cannot look up. */
  names: Map<string, string[]>;
  /** Every full path a name can be written as, from the folder: they work without the index. */
  paths: Set<string>;
}

/** The bare names of the files in subfolders. A name that a file in the folder root also has is left out: the root file wins. */
export function folderIndex(kind: FileKind, projectFiles: readonly string[]): FolderIndex {
  const files = folderFiles(kind, projectFiles);
  const paths = new Set(files.flatMap(writtenForms));
  const rootNames = new Set(files.filter(file => !file.includes("/")).flatMap(writtenForms));
  const names = new Map<string, string[]>();
  for (const file of files.filter(file => file.includes("/"))) {
    const base = file.slice(file.lastIndexOf("/") + 1);
    for (const [name, path] of [[base, file], [withoutExtension(base), withoutExtension(file)]]) {
      if (rootNames.has(name)) continue;
      const found = names.get(name) ?? [];
      if (!found.includes(path)) names.set(name, [...found, path]);
    }
  }
  for (const [name, found] of names) if (!plainName.test(name) || !found.every(path => plainName.test(path))) names.delete(name);
  return { names, paths };
}

export type NameLookup = { state: "found"; path: string } | { state: "ambiguous"; paths: string[] } | { state: "missing" };

/** How the class reads a name written in `\myfigure`, `\myplot` or `\mytable`: as written when it has a folder or a root file, else by the index. */
export function lookupName(kind: FileKind, name: string, projectFiles: readonly string[]): NameLookup {
  const index = folderIndex(kind, projectFiles);
  const written = name.trim();
  if (index.paths.has(written)) return { state: "found", path: written };
  if (written.includes("/")) return { state: "missing" };
  const found = index.names.get(written);
  if (!found) return { state: "missing" };
  return found.length === 1 ? { state: "found", path: found[0] } : { state: "ambiguous", paths: found };
}

/**
 * The text of `.labforge-files.tex`: one `\lfindex{folder}{name}{path}` line for each bare name of a file in a subfolder
 * and, for a name two subfolders share, `\lfindexdup{folder}{name}{path, path}` with its first path in `\lfindex`.
 */
export function fileIndexText(projectFiles: readonly string[]): string {
  const lines = ["% Written by LabForge before each build: bare file names for files in subfolders. Do not edit."];
  for (const kind of ["figure", "plot", "table"] as const) {
    const { names } = folderIndex(kind, projectFiles);
    for (const [name, paths] of [...names].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))) {
      lines.push(`\\lfindex{${fileFolders[kind]}}{${name}}{${paths[0]}}`);
      if (paths.length > 1) lines.push(`\\lfindexdup{${fileFolders[kind]}}{${name}}{${paths.join(", ")}}`);
    }
  }
  return lines.join("\n") + "\n";
}

/** The project file a figure, plot or table path points at: the path itself, or the file its bare name stands for. Null when there is none. */
export function existingFilePath(path: string, projectFiles: readonly string[]): string | null {
  if (projectFiles.includes(path)) return path;
  const found = /^(graphics|plots|tables)\/([^/]+)$/.exec(path);
  const kind = (Object.keys(fileFolders) as FileKind[]).find(key => fileFolders[key] === found?.[1]);
  if (!found || !kind) return null;
  const hit = lookupName(kind, found[2], projectFiles);
  if (hit.state !== "found") return null;
  const full = `${found[1]}/${hit.path}`;
  return projectFiles.find(file => file === full) ?? projectFiles.find(file => file.startsWith(`${full}.`)) ?? null;
}
