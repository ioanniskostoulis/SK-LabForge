// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The reports as the interface sees them, and the API that reads and writes them: the desktop app's preload bridge
// (window.labforge), or in the browser preview an adapter with one sample report in memory and no file access.

import type { EditorState } from "@codemirror/state";
import type { ForgeDesktopBridge } from "forge-shell/desktop/bridge";
import { untitledName } from "forge-shell/app/documents";
import type { PdfViewState } from "forge-shell/app/preview-stage";
import { presetNames, withStartOptions, type StartOptions } from "./document-class";
import type { ProjectFile } from "./file-browser";
import type { GeneratedListing } from "./generator-commands";
import type { PreviewResult } from "./generator-host";
import type { GeneratorSettings } from "../engine/generators";
import { plainMainTex, withPlotColors } from "../engine/preamble";
import type { BuildDiagnostic } from "../engine/tex-diagnostics";

// =====================================================================================================================
// GIVEN VALUES                                                                                 @anchor report-api.given
// =====================================================================================================================
/** The TeX engine a report builds with. */
export type ProjectBuilder = "xelatex" | "pdflatex" | "lualatex";
/** A report as the main process reports it: its files, presets and PDF state. */
export type Snapshot = { id: string; name: string; projectName: string; builder: ProjectBuilder; archive: string | null; files: ProjectFile[]; inputs: string[]; presets: string[]; hasPdf: boolean; building: boolean; pdfStale: boolean; staleGenerated?: string[] };
/** A report open in a tab: its snapshot, the text of main.tex and what the interface keeps for it. */
export type ProjectView = Snapshot & { path: string | null; dirty: boolean; text: string; revision: number; pdfBuiltRevision: number; /** What main.tex held when LabForge last read or wrote it. */ diskText: string; /** What main.tex held when the report was first read; it never follows later writes, so an untitled report built or saved to its scratch folder still has work. */ startText: string; asking: boolean; loaded: boolean; editorState: EditorState | null; pdfOpen: boolean; pdfWidth: number; pdfView: PdfViewState | null; pdfBuildState: "idle" | "succeeded" | "failed"; buildProblem: string };
/** What the interface asks of the main process (preload), or of the browser adapter in the preview. */
export type Api = {
  platform: string; preview?: boolean;
  listOpen(): Promise<Snapshot[]>; create(options?: { plotColors?: string; plain?: boolean } & StartOptions): Promise<Snapshot | null>; open(): Promise<string[]>; activate(id: string): Promise<Snapshot>;
  /** Whether a path is an older ZIP report that needs the in-page conversion choice. */
  isLegacyArchive?(file: string): Promise<boolean>;
  /** Open a report by its path after the in-page legacy conversion choice. Desktop only. */
  openPath?(file: string, convertLegacy?: boolean): Promise<Snapshot | null>;
  onOpenRequest?(callback: (file: string) => void): void;
  /** The path on disk of a file dropped on the window (Electron's `webUtils`). Desktop only. */
  pathForFile?(file: File): string;
  exportZipBytes?(id: string): Promise<Uint8Array>;
  /** Before a save: true when the report is in its place, its new state when the person showed where it is, null when it is missing. Desktop only. */
  locate?(id: string, ask: boolean): Promise<Snapshot | true | null>;
  save(id: string): Promise<Snapshot | null>; saveAs(id: string): Promise<Snapshot | null>; configure(id: string, patch: { name?: string; builder?: ProjectBuilder }): Promise<Snapshot>; close(id: string): Promise<boolean>; files(id: string): Promise<ProjectFile[]>;
  read(id: string, file: string): Promise<string>; write(id: string, file: string, content: string): Promise<Snapshot>;
  copyText(text: string): Promise<void>;
  /** The words of LabForge's dictionary before the shell's spelling, moved once into the editor preferences. Desktop only. */
  legacyWords?(): Promise<string[]>;
  commandInputSource(action: "begin" | "restore"): boolean;
  commandInputContext(active: boolean): void;
  rename(id: string, from: string, to: string): Promise<Snapshot>; add(id: string, folder: string): Promise<Snapshot>;
  mkdir(id: string, folder: string): Promise<Snapshot>; copy(id: string, from: string, to: string): Promise<Snapshot>;
  addDropped(id: string, folder: string, files: File[]): Promise<Snapshot>;
  /** SyncTeX: the source line at a point of the PDF, and the boxes a line was set in. Desktop only. */
  sourceAt?(id: string, page: number, x: number, y: number): Promise<{ file: string; line: number } | null>;
  pdfAt?(id: string, file: string, line: number): Promise<{ page: number; left: number; top: number; width: number; height: number }[]>;
  external(id: string, file: string): Promise<void>; reveal(id: string, file: string): Promise<void>; trash(id: string, file: string): Promise<Snapshot>; contents(id: string): Promise<void>; pdf(id: string): Promise<string | null>; build(id: string): Promise<{ success: boolean; summary: string; hasPdf: boolean; stale: boolean; diagnostics: string[]; issues: BuildDiagnostic[]; cancelled?: boolean }>; cancelBuild(id: string): Promise<boolean>; checkTex(builder: ProjectBuilder): Promise<{ ok: boolean; missing: string[]; message: string; url: string }>; openLink(url: string): Promise<void>;
  onOpened(callback: (project: Snapshot) => void): void; onChanged(callback: (project: Snapshot) => void): void;
  onError(callback: (id: string, error: string) => void): void;
  generated(id: string, kind: "plot" | "table"): Promise<GeneratedListing[]>; regenerate(id: string, files: string[]): Promise<{ file: string; changed?: boolean; error?: string }[]>;
  previewGenerated(id: string, kind: "plot" | "table", code: string, keys?: string): Promise<PreviewResult>;
  pickSpreadsheet(id: string): Promise<string | null>; sheets(id: string, source: string): Promise<string[]>; generatedCode(id: string, settings: GeneratorSettings): Promise<string>;
  saveGenerated(id: string, kind: "plot" | "table", code: string, source?: string): Promise<string>;
  createGenerated(id: string, settings: GeneratorSettings): Promise<string>; rewriteGenerated(id: string, file: string, settings: GeneratorSettings): Promise<void>;
};
declare global { interface Window { labforge?: Api; forge?: ForgeDesktopBridge } }

// =====================================================================================================================
// METHOD                                                                                      @anchor report-api.method
// =====================================================================================================================
/** The browser preview: one sample report built from the served templates, held in memory; file actions say they need the desktop app. */
export function browserAdapter(): Api {
  const sample = new Map<string, { snapshot: Snapshot; text: string; others: Map<string, string> }>();
  const make = async (plotColors?: string, start: StartOptions = {}): Promise<Snapshot> => {
    const id = crypto.randomUUID();
    const name = untitledName([...sample.values()].map(item => item.snapshot));
    const response = await fetch("report-main.tex");
    if (!response.ok) throw new Error("The LabForge TeX template is unavailable.");
    const tex = withStartOptions(withPlotColors(await response.text(), plotColors), start);
    const settingsResponse = await fetch("report-settings.tex");
    if (!settingsResponse.ok) throw new Error("The LabForge styles template is unavailable.");
    const settings = await settingsResponse.text();
    const [classResponse, bibliographyResponse] = await Promise.all([fetch("report-class.cls"), fetch("report-references.bib")]);
    if (!classResponse.ok || !bibliographyResponse.ok) throw new Error("The LabForge report files are unavailable.");
    const reportClass = await classResponse.text();
    const bibliography = await bibliographyResponse.text();
    const metadata = JSON.stringify({ name, builder: "xelatex" }, null, 2) + "\n";
    const latexmk = "# LabForge build settings, read by latexmk.\n$pdf_mode = 5;\n$aux_dir = '.build';\n$out_dir = '.';\n";
    const snapshot: Snapshot = { id, name, projectName: name, builder: "xelatex", archive: null, inputs: [], files: [{ path: ".labforge.json", kind: "other", size: metadata.length, hidden: true }, { path: ".latexmkrc", kind: "other", size: latexmk.length, hidden: true }, { path: ".labforge.cls", kind: "text", size: reportClass.length, hidden: true }, { path: "main.tex", kind: "tex", size: tex.length }, { path: ".settings.tex", kind: "tex", size: settings.length, hidden: true }, ...["graphics", "plots", "tables"].map(folder => ({ path: folder, kind: "folder" as const, size: 0 })), { path: "references.bib", kind: "text", size: bibliography.length }], presets: presetNames(settings), hasPdf: false, building: false, pdfStale: false };
    sample.set(id, { snapshot, text: tex, others: new Map([[".settings.tex", settings], [".labforge.cls", reportClass], [".labforge.json", metadata], [".latexmkrc", latexmk], ["references.bib", bibliography]]) });
    return snapshot;
  };
  const makePlain = async (): Promise<Snapshot> => {
    const id = crypto.randomUUID(), name = untitledName([...sample.values()].map(item => item.snapshot));
    const metadata = JSON.stringify({ name, builder: "xelatex" }, null, 2) + "\n";
    const snapshot: Snapshot = { id, name, projectName: name, builder: "xelatex", archive: null, inputs: [], files: [{ path: ".labforge.json", kind: "other", size: metadata.length, hidden: true }, { path: "main.tex", kind: "tex", size: plainMainTex.length }], presets: ["default"], hasPdf: false, building: false, pdfStale: false };
    sample.set(id, { snapshot, text: plainMainTex, others: new Map([[".labforge.json", metadata]]) });
    return snapshot;
  };
  const unavailable = () => { throw new Error("This action needs the LabForge desktop app."); };
  return { platform: navigator.platform.includes("Mac") ? "darwin" : "browser", preview: true,
    async listOpen() { return []; }, async create(options) { return options?.plain ? makePlain() : make(options?.plotColors, options); }, async open() { return []; },
    async activate(id) { return sample.get(id)!.snapshot; }, async save() { return unavailable(); }, async saveAs() { return unavailable(); },
    async configure(id, patch) {
      const item = sample.get(id)!;
      const snapshot = item.snapshot;
      if (patch.name) snapshot.projectName = snapshot.name = patch.name;
      if (patch.builder) snapshot.builder = patch.builder;
      item.others.set(".labforge.json", JSON.stringify({ name: snapshot.name, builder: snapshot.builder }, null, 2) + "\n");
      return snapshot;
    },
    async close(id) { return sample.delete(id); }, async files(id) { return sample.get(id)!.snapshot.files; },
    async read(id, file) { const item = sample.get(id)!; if (file === "main.tex") return item.text; const text = item.others.get(file); if (text === undefined) throw new Error(`${file} is not in this report.`); return text; },
    async copyText(text) { await navigator.clipboard.writeText(text); },
    commandInputSource() { return false; },
    commandInputContext() {},
    async write(id, file, text) {
      const item = sample.get(id)!;
      if (file === "main.tex") item.text = text;
      else { item.others.set(file, text); if (!item.snapshot.files.some(entry => entry.path === file)) item.snapshot.files = [...item.snapshot.files, { path: file, kind: "tex", size: text.length }]; else item.snapshot.files = item.snapshot.files.map(entry => entry.path === file ? { ...entry, size: text.length } : entry); if (file === ".settings.tex") item.snapshot.presets = presetNames(text); }
      return item.snapshot;
    },
    async rename() { return unavailable(); }, async mkdir() { return unavailable(); }, async copy() { return unavailable(); }, async add() { return unavailable(); }, async addDropped() { return unavailable(); }, async external() { return unavailable(); }, async reveal() { return unavailable(); }, async trash() { return unavailable(); }, async contents() { return unavailable(); },
    async pdf() { return null; }, async build() { return unavailable(); }, async cancelBuild() { return false; }, async checkTex() { return new URLSearchParams(location.search).has("tex-missing") ? { ok: false, missing: ["latexmk", "xelatex", "biber"], message: "TeX is not fully installed (missing: latexmk, xelatex, biber), so PDFs cannot be built. Editing and saving still work. Install a TeX distribution from https://tug.org/mactex/, restart LabForge, then build again. The smaller BasicTeX also works, with latexmk and biber added through tlmgr.", url: "https://tug.org/mactex/" } : { ok: true, missing: [], message: "", url: "" }; }, async openLink() {},
    async generated() { return []; }, async regenerate() { return unavailable(); }, async previewGenerated() { return unavailable(); }, async pickSpreadsheet() { return null; }, async sheets() { return []; }, async generatedCode() { return unavailable(); }, async saveGenerated() { return unavailable(); }, async createGenerated() { return unavailable(); }, async rewriteGenerated() { return unavailable(); }, onOpened() {}, onChanged() {}, onError() {} };
}

// =====================================================================================================================
// RESULT                                                                                      @anchor report-api.result
// =====================================================================================================================
/** The API of this window: the desktop bridge when there is one, else the browser adapter. */
export const reportApi = (): Api => window.labforge ?? browserAdapter();
