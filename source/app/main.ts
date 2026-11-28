// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The interface of LabForge. The shell wires the whole frame (createApp): menus and keys, tool strip, document tabs and
// welcome screen, panels, Terminal and Messages, status bar, Settings, Help and About. LabForge gives what is its own:
// its report projects (documents), the LaTeX editor and PDF preview (stage), the Build, Project and Files sections
// (inspector), the Plots and Tables panes, its menu actions (run) and its Terminal commands (command). Its menus,
// Settings rows and commands are defined in app-menus.ts, app-settings.ts and commands.ts.
import { createApp, type ForgeApp } from "forge-shell/app/create-app";
import type { ForgeDesktopBridge } from "forge-shell/desktop/bridge";
import { attachFileDrop } from "forge-shell/app/file-drop";
import { createCheckbox, createDropDown, createFieldRow, createValueRow, setDropDownValue } from "forge-shell/app/controls";
import { ConditionWatch, ProblemLocation, ProblemReporter, type MessageKind } from "forge-shell/app/messages";
import type { ConsoleResult } from "forge-shell/app/terminal";
import { createSettingsStore } from "forge-shell/app/settings";
import { InspectorSections } from "forge-shell/app/inspector-sections";
import { InspectorLayout } from "forge-shell/app/inspector-presets";
import { showContextMenu, showFieldPopover, type MenuEntry } from "forge-shell/app/context-menu";
import { workspaceMenu } from "forge-shell/app/properties";
import { setTip } from "forge-shell/app/tips";
import { runSharedCommand } from "forge-shell/app/shared-commands";
import { editorTarget } from "forge-shell/app/editor-target";
import { askExternalChange, externalAction } from "forge-shell/app/external-change";
import { classLineChange, fontSizes, presetNames, readClassOptions, type ClassOptions } from "./document-class";
import { collectShortcuts, shortcutText, type MenuNode } from "forge-shell/app/menus";
import { menuBarMenus } from "forge-shell/app/menu-bar";
import { newEntryName, renameWhenDrawn } from "forge-shell/app/file-tree";
import { askToApply, askToSave } from "forge-shell/app/dialogs";
import { exportFiles, type ExportBridge } from "forge-shell/app/export-files";
import type { ExportFormat } from "forge-shell/app/export-plan";
import { UI_ICONS } from "forge-shell/app/tool-icons";
import { dataPaletteIdOf } from "forge-shell/app/colour-palettes";
import { createFlyoutGroup } from "forge-shell/app/tool-flyout";
import { customTools, figureTools, insertFamilies, searchCommands, type InsertTool } from "./insert-tools";
import { commandDefinition, commandProblem, parseCustomCommands } from "./tex-commands";
import { addToPreamble, withPlotColors } from "../engine/preamble";
import { findFrameworkCommand, getCustomCommands, latexHelp, setCustomCommands, setReportPackageSource } from "./framework-commands";
import { editorPreferencesStorageKey, settingsStorageKey } from "forge-shell/app/profile";
import { EDITOR_FONT_SIZES, EDITOR_PREFERENCE_DEFAULTS, addToDictionary, createEditorPreferences, editorPreferenceCommand, lineEndingOf, textForSave, type EditorPreferenceValues } from "forge-shell/app/editor-preferences";
import { createAutosave, createRecovery, askToRecover } from "forge-shell/app/saving";
import { hasUnsavedWork, untitledName } from "forge-shell/app/documents";
import { createHealthTracker, healthCommand, type HealthTracker } from "forge-shell/app/health";
import { ABOUT_SECTIONS, INCLUDED_WORKS, showWritingHelper } from "./about";
import { PdfViewer } from "./pdf-viewer";
import type { PdfView } from "./pdf-stage";
import { filesDefaults, renderFileArea, restoreFilesSettings, treeIsEmpty, type FilesSettings, type ProjectFile } from "./file-browser";
import { LatexEditor, bracketDepths, connectEditorPreferences, latexHighlight, latexLanguage, latexPreferences, latexRuns, setCitationSource } from "./latex-editor";
import { flashLine } from "./line-flash";
import { entryAt, indexSource, labelAt, referenceProblems, renameLabel, targetAt, type CodeTarget, type SourceIndex } from "./source-index";
import { stateHeadings } from "./outline";
import { editorOutline } from "forge-shell/app/editor-outline";
import { renderBlockForm, type BlockEdit } from "./block-form";
import { applyFindTips, createFindBar, type FindBar } from "forge-shell/app/find-bar";
import { latexEditorDefaults, latexOptionCommand, latexToggles, legacyEditorPreferences, restoreEditorSettings, type EditorSettings, type LatexEditorOptions } from "./editor-settings";
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { redo as redoSupporting, selectAll as selectAllSupporting, undo as undoSupporting } from "@codemirror/commands";
import { SupportingViews, type SupportingView } from "./supporting-views";
import { supportingTextFile } from "./supporting-file-rules";
import { tableColumns, type GeneratorSettings } from "../engine/generators";
import type { BuildDiagnostic } from "../engine/tex-diagnostics";
import { GeneratorPane } from "forge-shell/app/generator-pane";
import { codeShare, optionsShare, restoreShare } from "forge-shell/app/generator-layout";
import { syntaxHighlighting } from "@codemirror/language";
import { generatorPaneHost, type GeneratorApp, type GeneratorPaneParts, type PreviewResult } from "./generator-host";
import { pdfPages } from "./generator-pdf";
import { includeLine } from "./generator-form";
import { isDataSpreadsheet } from "../engine/project-paths";
import { smartOn } from "../engine/smart-formatting";
import { findGenerated, listingComment, plotColorChoices, plotDefaults, plotPaletteRow, plotFromArguments, readPlotDefaults, setPlotDefault, tableFromArguments, type GeneratedListing } from "./generator-commands";
import { ACTIONS, APP_COMMANDS, ITEMS, PROFILE, SHARED, WORKSPACE, catalog, generatorCommands, generatorTerminal } from "./commands";
import { MENU_BAR, menuState } from "./app-menus";
import { SETTINGS, settingsHost } from "./app-settings";

/** The profile as the shell's storage keys and the report code read it. */
const forgeApp = PROFILE;

declare const __FORGE_VERSION__: string;
declare const __LABFORGE_LOGO__: string;
declare const __LABFORGE_WELCOME__: string;
/** The Stage's markup (public/center.html): the editor, its find tile and the PDF preview. */
declare const __LABFORGE_CENTER__: string;

type ProjectBuilder = "xelatex" | "pdflatex" | "lualatex";
type Snapshot = { id: string; name: string; projectName: string; builder: ProjectBuilder; archive: string | null; files: ProjectFile[]; inputs: string[]; presets: string[]; hasPdf: boolean; building: boolean; pdfStale: boolean; staleGenerated?: string[] };
type ProjectView = Snapshot & { path: string | null; dirty: boolean; text: string; revision: number; pdfBuiltRevision: number; /** What main.tex held when LabForge last read or wrote it. */ diskText: string; /** What main.tex held when the report was first read; it never follows later writes, so an untitled report built or saved to its scratch folder still has work. */ startText: string; asking: boolean; loaded: boolean; editorState: EditorState | null; pdfOpen: boolean; pdfWidth: number; pdfView: PdfView | null; pdfBuildState: "idle" | "succeeded" | "failed"; buildProblem: string };
type Api = {
  platform: string; preview?: boolean;
  listOpen(): Promise<Snapshot[]>; create(options?: { plotColors?: string }): Promise<Snapshot | null>; open(): Promise<string[]>; activate(id: string): Promise<Snapshot>;
  /** Whether a path is an older ZIP report that needs the in-page conversion choice. */
  isLegacyArchive?(file: string): Promise<boolean>;
  /** Open a report by its path after the in-page legacy conversion choice. Desktop only. */
  openPath?(file: string, convertLegacy?: boolean): Promise<Snapshot | null>;
  onOpenRequest?(callback: (file: string) => void): void;
  /** The path on disk of a file dropped on the window (Electron's `webUtils`). Desktop only. */
  pathForFile?(file: File): string;
  exportZipBytes?(id: string): Promise<Uint8Array>;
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

function browserAdapter(): Api {
  const sample = new Map<string, { snapshot: Snapshot; text: string; others: Map<string, string> }>();
  const make = async (plotColors?: string): Promise<Snapshot> => {
    const id = crypto.randomUUID();
    const name = untitledName([...sample.values()].map(item => item.snapshot));
    const response = await fetch("report-main.tex");
    if (!response.ok) throw new Error("The LabForge TeX template is unavailable.");
    const tex = withPlotColors(await response.text(), plotColors);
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
  const unavailable = () => { throw new Error("This action needs the LabForge desktop app."); };
  return { platform: navigator.platform.includes("Mac") ? "darwin" : "browser", preview: true,
    async listOpen() { return []; }, async create(options) { return make(options?.plotColors); }, async open() { return []; },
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
const api = window.labforge ?? browserAdapter();
/** Menus, tips and the Shortcuts dialog name the keys of this platform (the browser preview on a Mac counts as macOS). */
const isMac = api.platform === "darwin";
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
/** The running frame (createApp, at the end of this file). The hooks it calls while it starts find it not yet set. */
let app: ForgeApp<ProjectView> | undefined;
/** The open reports, in tab order: the frame's documents. */
const projects = (): readonly ProjectView[] => app?.documents() ?? [];
let active: ProjectView | null = null;
/** True while an outside change is being put into the editor, or a saved fold is being restored: neither is a user edit. */
let importing = false;
let statusTimer: number | undefined;
/** Plots and Tables: the shell's pane, what LabForge gives it, and the data files its Source list was drawn with. */
let generatorPanes: { pane: GeneratorPane; parts: GeneratorPaneParts; files: string }[] = [];
/** The report the Plots and Tables panes show. */
let paneProject: string | null = null;
/** Opens and scrolls to an inspector section (Project properties… in the context menus). */
let inspectorReveal: (key: InspectorKey) => void = () => {};
type InspectorKey = "build" | "project" | "outline" | "files";
const inspectorSections: Record<InspectorKey, boolean> = { build: true, project: true, outline: true, files: true };
/** Tree view folders the user collapsed, per report, for this session. */
const collapsedFolders = new Map<string, Set<string>>();
/** The selected row of the Files tree, per report. */
const selectedFiles = new Map<string, { path: string | null }>();
/** The Stage's parts, made when the frame draws the Stage (mountStage). */
let findBar!: FindBar;
let pdfViewer!: PdfViewer;
let supportingViews!: SupportingViews;
let editor!: LatexEditor;
/** The Inspector's element, given by the frame. */
let inspectorHost: HTMLElement | null = null;
/** A report that is being opened, before the frame has its tab (include adds it). */
const pending = new Map<string, ProjectView>();
let reporter: ProblemReporter | undefined;
/** Build problems at a line of a file, logged once each while they stay (the shell's diagnostics bridge). */
const problemReporter = (): ProblemReporter => reporter ??= new ProblemReporter(app!.messages);
/** The menus as the frame draws them now, for the context menus, the find tips and the editor's reserved keys. */
function menuNodes(hasDocument = !!active): MenuNode[] {
  const frame = app?.store.settings;
  return menuBarMenus(MENU_BAR, { hasDocument, hasSelection: false, appearance: frame?.appearance ?? "dark", showInspector: frame?.showInspector ?? true,
    showBottomPanel: frame?.showBottomPanel ?? true, desktop: !api.preview, nativeAppMenu: false, mac: isMac });
}
/** The PDF was built from older text, so a SyncTeX position can be a line or two off. */
const pdfBehind = (project: ProjectView): boolean => project.pdfStale || project.revision !== project.pdfBuiltRevision;
/** ⌘-click on the PDF: put the cursor on the source line of that spot, in main.tex or the file it comes from. */
async function jumpFromPdf(page: number, x: number, y: number): Promise<void> {
  const project = active;
  if (!project || !api.sourceAt) return;
  const found = await api.sourceAt(project.id, page, x, y).catch(() => null);
  if (project !== active) return;
  if (!found) { updateStatus("No source line for this spot. Build PDF to link the PDF and the text.", "warning"); return; }
  if (found.file !== "main.tex" && !project.files.some(file => file.path === found.file)) { updateStatus("This spot is set by the report class, not by a file of the report.", "info"); return; }
  if (found.file === "main.tex") flashLine(editor.view, found.line);
  else {
    try { await openSupportingFile(project, found.file); } catch (error) { report(`Could not open ${found.file}: ${problemText(error)}`, "error", project); return; }
    const view = supportingViews.find(project.id, found.file)?.view;
    if (view) flashLine(view, found.line);
  }
  if (pdfBehind(project)) updateStatus("The PDF is older than the text, so the line may be off. Build PDF to update it.", "info");
}
// ---- Navigation in the code: outline, block form, ⌘-click, label renaming, reference check, PDF following ----

let indexCache: { text: string; index: SourceIndex } | null = null;
/** The active report's main.tex read for navigation, kept until the text changes. */
function sourceIndex(): SourceIndex | null {
  if (!active) return null;
  const text = editor.text;
  if (indexCache?.text !== text) indexCache = { text, index: indexSource(text) };
  return indexCache.index;
}
const reportLanguage = (): "greek" | "english" => readClassOptions(editor.text)?.language === "english" ? "english" : "greek";
let blockHost: HTMLElement | null = null;
/** The Outline's list, drawn by the shell's editorOutline and moved into the inspector each time it is drawn. */
const outlineList = document.createElement("div");
/** What the Block section shows: the text and command it was drawn for, so a field never writes into changed text. */
let shownBlock: { text: string; from: number } | null = null;
let navigationTimer: number | undefined;
function scheduleNavigation(): void {
  if (navigationTimer) clearTimeout(navigationTimer);
  navigationTimer = window.setTimeout(renderNavigation, 150);
}
function renderNavigation(): void {
  const index = sourceIndex(), offset = editor.state.selection.main.head;
  if (!blockHost || blockHost.contains(document.activeElement)) return;
  const entry = index ? entryAt(index, offset) : undefined, text = editor.text;
  if (shownBlock && entry && shownBlock.text === text && shownBlock.from === entry.from) return;
  shownBlock = entry ? { text, from: entry.from } : null;
  renderBlockForm(blockHost, entry, text, edit => applyBlockEdit(edit, text));
}
/** Write a Block field into main.tex as one undoable edit, unless the text moved on since the form was drawn. */
function applyBlockEdit(edit: BlockEdit, drawnFor: string): void {
  if (!active || editor.text !== drawnFor) { shownBlock = null; scheduleNavigation(); return; }
  if (edit.from === edit.to && !edit.insert) return;
  editor.replace(edit.from, edit.to, edit.insert);
  shownBlock = null;
  scheduleNavigation();
}
function goToOffset(offset: number): void { flashLine(editor.view, editor.state.doc.lineAt(offset).number, offset); }

/** ⌘-click in the code: true when the click names a label, file or citation, which then opens. */
function followCode(offset: number): boolean {
  const index = sourceIndex();
  const target = index ? targetAt(index, offset) : null;
  if (!target) return false;
  void openCodeTarget(target);
  return true;
}
async function openCodeTarget(target: CodeTarget): Promise<void> {
  const project = active;
  if (!project) return;
  if (target.kind === "label") {
    if (target.at) goToOffset(target.at.from); else updateStatus(`No label named ${target.name} in main.tex.`, "warning");
    return;
  }
  const path = target.kind === "file" ? target.path : bibliographyPath(project);
  if (!path) { updateStatus("This report has no references.bib.", "warning"); return; }
  if (!project.files.some(file => file.path === path)) { updateStatus(`${path} is not in the report.`, "warning"); return; }
  try { await openSupportingFile(project, path); } catch (error) { report(`Could not open ${path}: ${problemText(error)}`, "error", project); return; }
  if (target.kind !== "citation") return;
  const view = supportingViews.find(project.id, path)?.view;
  if (!view) return;
  const key = target.key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const at = new RegExp(`@\\w+\\s*[{(]\\s*${key}\\s*,`).exec(view.state.doc.toString());
  if (at) flashLine(view, view.state.doc.lineAt(at.index).number); else updateStatus(`No entry ${target.key} in ${path}.`, "warning");
}

/** Why `from` cannot be renamed to `to`, or null. */
function renameProblem(from: string | undefined, to: string | undefined): string | null {
  const index = sourceIndex();
  if (!index || !from || !to) return catalog.noDocumentMessage;
  if (!index.labels.has(from)) return `No label named ${from} in main.tex.`;
  if (/[\s,{}\\%#\[\]]/.test(to)) return "A label cannot contain spaces, commas, brackets, braces, backslashes or % and #.";
  if (to !== from && index.labels.has(to)) return `Label ${to} already exists. Choose another name.`;
  return null;
}
/** Rename a label and every reference to it in main.tex as one undoable edit; returns the result sentence. */
function applyRename(from: string, to: string): string {
  const index = sourceIndex()!;
  if (from === to) return `${from} is already the name.`;
  const edits = renameLabel(index, from, to);
  editor.view.dispatch({ changes: edits, userEvent: "input" });
  const text = `Renamed ${from} to ${to} in ${edits.length} ${edits.length === 1 ? "place" : "places"}.`;
  if (active) report(text, "info", active);
  return text;
}
/** Edit › Rename label: the label at the cursor, or the one a reference there names. */
function renameLabelAtCursor(): void {
  const index = sourceIndex(), head = editor.state.selection.main.head;
  const label = index ? labelAt(index, head) : null;
  if (!label) { updateStatus("Put the cursor on a label or a reference to rename it.", "warning"); return; }
  const at = editor.view.coordsAtPos(head);
  showFieldPopover(at?.left ?? 200, (at?.bottom ?? 120) + 4, "Rename label", [{ label: "New name", value: label }], values => {
    const name = values[0].trim();
    const problem = renameProblem(label, name);
    if (problem) return { field: 0, error: problem };
    applyRename(label, name);
    return null;
  });
}

/** Reference problems go to Messages as standing conditions, after Save and after a build. */
function checkReferences(project: ProjectView): void {
  if (project !== active) return;
  const index = sourceIndex();
  if (!index) return;
  let watch = conditionWatches.get(project); if (!watch) conditionWatches.set(project, watch = new ConditionWatch());
  const texts = { undefined: (name: string) => `Reference to ${name}, which no label defines.`, duplicate: (name: string) => `Label ${name} is defined more than once.`, unused: (name: string) => `Label ${name} is never referenced.` };
  // Each finding names main.tex at its line, which a click opens (openProblem).
  watch.update(app!.messages, referenceProblems(index).map(problem => [`reference-${problem.kind}:${problem.name}`, problem.kind === "unused" ? "info" : "warning",
    texts[problem.kind](problem.name), new ProblemLocation("main.tex", editor.state.doc.lineAt(problem.span.from).number)]));
  renderStatus();
}

let followTimer: number | undefined, followed = 0;
/** View › PDF follows cursor: keep the cursor's line in view in the PDF, without moving it when it is already shown. */
function scheduleFollow(): void {
  if (!prefs.pdfFollow || api.preview || !api.pdfAt) return;
  if (followTimer) clearTimeout(followTimer);
  followTimer = window.setTimeout(() => {
    const project = active;
    if (!project?.pdfOpen || !project.hasPdf || !editor.hasFocus) return;
    const line = editor.state.doc.lineAt(editor.state.selection.main.head).number;
    if (line === followed) return;
    followed = line;
    void api.pdfAt!(project.id, "main.tex", line).then(boxes => {
      if (project === active && boxes.length) pdfViewer.follow(boxes[0].page, boxes[0].left, boxes[0].top, boxes[0].width, boxes[0].height);
    }).catch(() => {});
  }, 350);
}

/** Document › Show in PDF: outline where the cursor's line was set in the PDF. */
async function showInPdf(): Promise<void> {
  const project = active;
  if (!project || !api.pdfAt) return;
  const side = supportingViews.focused() ?? (lastFocus ? supportingViews.files(project.id).find(file => file.root.contains(lastFocus)) : undefined);
  const view = side?.view ?? editor.view;
  const file = side?.path ?? "main.tex";
  const line = view.state.doc.lineAt(view.state.selection.main.head).number;
  const boxes = await api.pdfAt(project.id, file, line).catch(() => []);
  if (project !== active) return;
  if (!boxes.length) { updateStatus(project.hasPdf ? "This line is not in the PDF. Build PDF to update it." : "No PDF in this report yet. Build to preview it.", "warning"); return; }
  if (!project.pdfOpen) { project.pdfOpen = true; renderTree(); await loadPdf(); }
  // A line wrapped over several rows gives a box for each; outline them together on the first page.
  const page = boxes[0].page, same = boxes.filter(box => box.page === page);
  const left = Math.min(...same.map(box => box.left)), top = Math.min(...same.map(box => box.top));
  const right = Math.max(...same.map(box => box.left + box.width)), bottom = Math.max(...same.map(box => box.top + box.height));
  pdfViewer.reveal(page, left, top, right - left, bottom - top);
  if (pdfBehind(project)) updateStatus("The PDF is older than the text, so the place may be off. Build PDF to update it.", "info");
}

/** LabForge's own preferences, apart from the frame's (appearance, panels, Terminal, autosave: `labforge.settings`, kept by createApp). */
type Preferences = { generatorOptionsShare: number; generatorCodeShare: number; editorFontSize: number; editor: LatexEditorOptions; files: FilesSettings; pdfFollow: boolean; buildOnSave: boolean };
const defaults: Preferences = { generatorOptionsShare: optionsShare.initial, generatorCodeShare: codeShare.initial, editorFontSize: 14, editor: latexEditorDefaults, files: filesDefaults, pdfFollow: false, buildOnSave: false };
const appSettingsKey = `${settingsStorageKey(forgeApp)}.app`;
/** Before the frame kept its own settings, LabForge kept these beside them in `labforge.settings`; they move here once. */
const legacySettings: Record<string, unknown> = (() => {
  try { return localStorage.getItem(appSettingsKey) === null ? JSON.parse(localStorage.getItem(settingsStorageKey(forgeApp)) ?? "{}") : {}; } catch { return {}; }
})();
/**
 * The plot colours LabForge kept in its own preferences before the frame kept them; "" when there are none to move. Read
 * before either store saves: a save of LabForge's drops the old value, and one of the frame's stores its default.
 */
const oldPlotColours: string = (() => {
  try {
    const own = JSON.parse(localStorage.getItem(appSettingsKey) ?? "{}") as Record<string, unknown>;
    const frameStored = JSON.parse(localStorage.getItem(settingsStorageKey(forgeApp)) ?? "{}") as Record<string, unknown>;
    return typeof own.dataPalette === "string" && frameStored.dataPalette === undefined ? own.dataPalette : "";
  } catch { return ""; /* No storage: the default stays. */ }
})();
/** The shared editor options LabForge stored itself before forge-shell 8, moved into the shell's store once (below). */
let legacyEditor: Partial<EditorPreferenceValues> | null = null;
const settingsStore = createSettingsStore<Preferences>(appSettingsKey, defaults, saved => {
  const stored: Record<string, unknown> = Object.keys(saved).length ? saved : legacySettings;
  const validNumber = (value: unknown, min: number, max: number, fallback: number): number =>
    typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : fallback;
  return {
    editorFontSize: validNumber(stored.editorFontSize, 10, 24, defaults.editorFontSize),
    // The shared options in `editor` (and the earlier top-level `editorWrap`) belong to the shell's editor preferences now.
    editor: (legacyEditor = legacyEditorPreferences(stored.editor, stored.editorWrap), restoreEditorSettings(stored.editor)),
    files: restoreFilesSettings(stored.files),
    pdfFollow: stored.pdfFollow === true,
    buildOnSave: stored.buildOnSave === true,
    generatorOptionsShare: restoreShare(stored.generatorOptionsShare, optionsShare),
    generatorCodeShare: restoreShare(stored.generatorCodeShare, codeShare),
  };
});
const prefs = settingsStore.settings;
const recovery = createRecovery(`${settingsStorageKey(forgeApp)}.documents.drafts`);
const health: HealthTracker = createHealthTracker({ storageKey: `${settingsStorageKey(forgeApp)}.health` });
// The caret, brackets, highlight, gutter, view and text options of every editor, the shell's (Settings › Editor, the `editor` command).
const editorPreferences = createEditorPreferences(editorPreferencesStorageKey(forgeApp));
try { if (legacyEditor && localStorage.getItem(editorPreferencesStorageKey(forgeApp)) === null) editorPreferences.update(legacyEditor); } catch { /* No storage: the defaults stay. */ }
/** What the editors are drawn with: the shell's editor preferences and LabForge's own options. */
const editorSettings = (): EditorSettings => ({ ...editorPreferences.get(), ...prefs.editor });
// LabForge's own Settings rows (app-settings.ts) read and change these preferences.
settingsHost.latex = () => prefs.editor;
settingsHost.setLatex = change => setEditorSettings(change);
settingsHost.showHidden = () => prefs.files.showHidden;
settingsHost.setShowHidden = show => setFilesSettings({ showHidden: show });
// Spell check is the shell's, through the desktop bridge; set before the first editor is made.
connectEditorPreferences(editorPreferences, window.forge?.spelling ?? null);
/** A menu bar item as a context-menu entry, with its label, key and check mark; null when the menus lack it or it is off. */
function menuEntry(id: string): MenuEntry | null {
  const find = (nodes: readonly MenuNode[]): MenuNode | undefined => {
    for (const node of nodes) { if (node.id === id) return node; const inner = node.submenu && find(node.submenu); if (inner) return inner; }
    return undefined;
  };
  const node = find(menuNodes());
  if (!node || node.enabled === false) return null;
  return { label: node.label ?? id, ...(node.key ? { key: node.key } : {}), ...(node.checked !== undefined ? { checked: node.checked } : {}), action: () => { runAction(id); } };
}
const menuEntries = (ids: readonly string[]): MenuEntry[] => ids.map(menuEntry).filter((entry): entry is MenuEntry => !!entry);
/** The editor's right-click: add, edit and view, then Project properties…. */
function editorMenu(): MenuEntry[] {
  if (!active) return [];
  const project = active;
  return workspaceMenu({
    add: [{ label: "Add files…", action: () => { void api.add(project.id, "graphics").then(updateSnapshot).catch(error => report(`Could not add files: ${problemText(error)}`, "error", project)); } }],
    edit: menuEntries(["edit.undo", "edit.redo", "edit.cut", "edit.copy", "edit.paste", "edit.selectAll", "edit.toggleComment"]),
    view: menuEntries(["view.wrap", "view.fold-all", "view.unfold-all", "view.pdf"]),
    project: () => projectProperties(),
  });
}
/** The file tree's empty space: the tree's own New and Add come first, then view and Project properties…. */
function filesMenu(): MenuEntry[] {
  return active ? workspaceMenu({ view: menuEntries(["view.hidden-files"]), project: () => projectProperties() }) : [];
}
function projectProperties(): void {
  if (app && !app.store.settings.showInspector) app.store.updateSettings({ showInspector: true });
  inspectorReveal("project");
}
function updatePrefs(patch: Partial<Preferences>): void {
  settingsStore.updateSettings(patch);
  refreshMenu();
}
/** LabForge's toggles in the menus (app-menus.ts) read `menuState`; the frame then draws the menus, tabs and status again. */
function refreshMenu(): void {
  Object.assign(menuState, { wrap: editorSettings().wrap, showHidden: prefs.files.showHidden, pdfFollow: prefs.pdfFollow, buildOnSave: prefs.buildOnSave });
  app?.refresh();
}

/** A line in Messages, for every report (the frame keeps one log), and the same sentence in the status bar for a while. */
function report(text: string, kind: MessageKind = "info", _target: ProjectView | null = active): void {
  app?.messages.add(kind, text);
  updateStatus(text, kind);
}
let statusDetail = "", statusKind: MessageKind = "info";
/** The editor's readouts at the right of the status bar: the cursor, a selection, and the text size as a zoom (14 px is 100%). */
function editorReadouts(): string[] {
  if (!active) return [];
  const selection = editor.state.selection.main, line = editor.state.doc.lineAt(selection.head);
  return [`Ln ${line.number}, Col ${selection.head - line.from + 1}`, ...(selection.empty ? [] : [`${Math.abs(selection.to - selection.from)} selected`]), `${Math.round(editorPreferences.get().fontSize / EDITOR_PREFERENCE_DEFAULTS.fontSize * 100)}%`];
}
/** LabForge's part of the status bar (the frame adds the document's name, the problems count and the line ending). */
function frameStatus() {
  const persistentProblem = active?.building ? "" : active?.buildProblem ?? "";
  return { stateLabel: active?.building ? "Building" : "Ready", stateColor: statusKind === "error" || persistentProblem ? "var(--error)" : active?.building ? "var(--accent-light)" : "var(--text3)",
    summary: active?.name ?? "", hint: statusDetail || persistentProblem || null, readouts: editorReadouts() };
}
/** The status bar alone, drawn again for a caret move or a state change (the menus and tabs stay as they are). */
function renderStatus(): void {
  app?.refreshStatus();
}
function updateStatus(detail = "", kind: MessageKind = "info"): void {
  if (statusTimer) clearTimeout(statusTimer);
  statusDetail = detail; statusKind = kind;
  renderStatus();
  if (detail) statusTimer = window.setTimeout(() => updateStatus(), 4000);
}
/** Messages lines `file:line` (build problems, reference findings) open the file at the line. */
async function openLocation(location: ProblemLocation): Promise<void> {
  const project = active;
  if (!project) return;
  if (location.file === "main.tex") { flashLine(editor.view, Math.min(location.line, editor.state.doc.lines)); return; }
  try { await openSupportingFile(project, location.file); } catch (error) { report(`Could not open ${location.file}: ${problemText(error)}`, "error", project); return; }
  const file = supportingViews.find(project.id, location.file);
  if (file) flashLine(file.view, Math.min(location.line, file.view.state.doc.lines));
}
function wrapSnapshot(value: Snapshot): ProjectView {
  return { ...value, path: value.archive, dirty: false, text: "", revision: 0, pdfBuiltRevision: 0, diskText: "", startText: "", asking: false, loaded: false, editorState: null, pdfOpen: false, pdfWidth: 48, pdfView: null, pdfBuildState: "idle", buildProblem: "" };
}
function renderPdfBuildState(project: ProjectView | null = active): void {
  const indicator = $("pdf-build-state");
  const text = !project?.pdfOpen ? "" : project.building ? "Building…" : project.pdfBuildState === "failed"
    ? project.hasPdf ? "Build failed. Showing last preview." : "Build failed."
    : project.pdfStale || project.revision !== project.pdfBuiltRevision && project.hasPdf ? "Preview out of date."
    : project.pdfBuildState === "succeeded" ? "Build succeeded." : "";
  indicator.textContent = text;
  indicator.hidden = !text;
}
function updateSnapshot(value: Snapshot): ProjectView {
  const project = projects().find(item => item.id === value.id) ?? pending.get(value.id) ?? wrapSnapshot(value);
  if (!projects().includes(project)) pending.set(value.id, project);
  Object.assign(project, value);
  project.path = value.archive;
  if (project === active) { editor.setProjectFiles(project.files.filter(file => file.kind !== "folder").map(file => file.path)); refreshCitations(); refreshMenu(); document.title = `${project.name}: ${forgeApp.identity.name}`; if (figureTools(project.files).map(item => item.id).join("\n") !== figuresShown) { buildInsertFamilies(); setInsertEnabled(true); } renderTree(); renderTabs(); updateStatus(); renderPdfBuildState(); refreshPaneSources(); }
  return project;
}
/** The edited state last sent to the main process. */
let sentEdited = false;
function syncEdited(): void {
  const edited = projects().some(project => project.dirty || supportingViews.hasDirty(project.id));
  // The shell's window state hears it (the bridge's setEdited): the window asks before closing, and an update waits.
  if (edited !== sentEdited) { sentEdited = edited; window.forge?.setEdited(edited); }
}
function renderTabs(): void {
  syncEdited();
  // A tab is marked unsaved while main.tex or a file beside it is; the frame draws the tabs at once (refresh).
  const open = projects(), mainDirty = open.map(project => project.dirty);
  open.forEach(project => { project.dirty ||= supportingViews.hasDirty(project.id); });
  try { app?.refresh(); }
  finally { open.forEach((project, index) => { project.dirty = mainDirty[index]; }); }
}
function writingLanguage(project: ProjectView): string { return readClassOptions(project.text)?.language === "english" ? "en" : "el"; }
async function openSupportingFile(project: ProjectView, path: string): Promise<void> {
  if (path === "main.tex") { if (project !== active) await bringToFront(project); editor.focus(); return; }
  if (!supportingTextFile(path)) { await api.external(project.id, path); return; }
  if (project !== active) await bringToFront(project);
  const existing = supportingViews.find(project.id, path);
  if (existing) { existing.view.focus(); return; }
  const text = await api.read(project.id, path);
  if (project !== active) return;
  supportingViews.open(project.id, path, text);
  supportingViews.showProject(project.id, project.pdfOpen, writingLanguage(project));
}
/** Line breaks as the editor holds them: a file written with CRLF reads back as the same text. */
const lfText = (text: string): string => text.replace(/\r\n/g, "\n");
/** What a file is written as: Settings › Editor, with the line ending the file had on disk (`disk`); a new file takes the preference. */
const savedText = (text: string, disk: string): string => textForSave(text, { ...editorPreferences.get(), lineEnding: lineEndingOf(disk) ?? editorPreferences.get().lineEnding });
/**
 * Before a save, the editor takes what Trim trailing whitespace and Final newline make of its text, as one undoable
 * edit of only what differs, so the text shown is the text saved; the line ending is applied when the file is written.
 */
function tidyForSave(view: EditorView): void {
  const current = view.state.doc.toString();
  const next = textForSave(current, { ...editorPreferences.get(), lineEnding: "lf" });
  if (next === current) return;
  let start = 0;
  while (start < current.length && start < next.length && current[start] === next[start]) start++;
  let end = 0;
  while (end < current.length - start && end < next.length - start && current[current.length - 1 - end] === next[next.length - 1 - end]) end++;
  view.dispatch({ changes: { from: start, to: current.length - end, insert: next.slice(start, next.length - end) } });
}
async function saveSupportingFile(file: SupportingView): Promise<boolean> {
  if (!file.dirty) return true;
  const project = projects().find(item => item.id === file.projectId);
  if (!project) return false;
  try {
    if (file.editable) tidyForSave(file.view);
    const written = savedText(file.view.state.doc.toString(), file.diskText);
    const prior = file.diskText; file.diskText = written;
    try { updateSnapshot(await api.write(project.id, file.path, written)); }
    catch (error) { file.diskText = prior; throw error; }
    file.dirty = file.view.state.doc.toString() !== lfText(written);
    file.root.querySelector<HTMLElement>(".side-view-dirty")!.hidden = !file.dirty;
    renderTabs();
    return true;
  } catch (error) { report(`Could not save ${file.path}: ${problemText(error)}`, "error", project); return false; }
}
async function saveSupportingFiles(project: ProjectView): Promise<boolean> {
  for (const file of supportingViews.files(project.id)) if (!(await saveSupportingFile(file))) return false;
  return true;
}
async function closeSupportingView(file: SupportingView): Promise<void> {
  if (file.dirty) {
    const choice = await askToSave(file.path);
    if (choice === "cancel" || (choice === "save" && !(await saveSupportingFile(file)))) return;
  }
  supportingViews.remove(file);
  renderTabs();
}
async function checkSupportingExternal(project: ProjectView): Promise<void> {
  for (const file of supportingViews.files(project.id)) {
    if (file.asking) continue;
    let disk: string;
    try { disk = await api.read(project.id, file.path); } catch { continue; }
    if (disk === file.diskText) continue;
    if (file.dirty) {
      if (project !== active) continue;
      file.asking = true;
      const choice = await askExternalChange(file.path, forgeApp.identity.name).finally(() => { file.asking = false; });
      if (choice === "keep") { file.diskText = disk; continue; }
      disk = await api.read(project.id, file.path);
    }
    file.diskText = disk;
    const old = file.view.state.doc.toString();
    if (old !== disk) file.view.dispatch({ changes: { from: 0, to: old.length, insert: disk } });
    file.dirty = false;
    file.root.querySelector<HTMLElement>(".side-view-dirty")!.hidden = true;
    renderTabs();
    report(`${file.path} was updated from outside LabForge.`, "info", project);
  }
}
function setWorkspace(): void {
  const open = !!active;
  $("writing-workspace").hidden = !open;
  document.body.classList.toggle("no-docs", !open);
  $("inspector").inert = !open;
  if (paneProject !== (active?.id ?? null)) showPaneProject(active?.id ?? null);
  if (!open) renderTree();
  supportingViews.showProject(active?.id ?? null, active?.pdfOpen ?? false, active ? writingLanguage(active) : "el");
  document.title = active ? `${active.name}: ${forgeApp.identity.name}` : forgeApp.identity.name;
  buildInsertFamilies(); setInsertEnabled(open);
  renderTabs(); updateStatus(); refreshMenu();
}
/** Spreadsheets beside the report file, then those still kept in data/ by older reports. */
const dataFiles = (): string[] => [...(active?.inputs ?? []), ...(active?.files ?? []).filter(file => file.kind !== "folder" && isDataSpreadsheet(file.path)).map(file => file.path)];
/** A source the report no longer offers falls back to the first spreadsheet. */
function checkPaneSource({ pane, parts }: (typeof generatorPanes)[number]): void {
  if (paneProject && parts.stale(pane.values)) pane.set(parts.fallback());
}
/** Plots and Tables show each report's own options, code and preview. */
function showPaneProject(id: string | null): void {
  paneProject = id;
  for (const item of generatorPanes) { item.files = dataFiles().join("\n"); item.pane.showDocument(id); checkPaneSource(item); }
}
/** The report's files changed: the panes draw again only when the data files did, so typing is not interrupted. */
function refreshPaneSources(): void {
  for (const item of generatorPanes) {
    const files = dataFiles().join("\n");
    if (!paneProject || files === item.files) continue;
    item.files = files;
    checkPaneSource(item);
    item.pane.refresh();
  }
}
/** The frame shows a report and then loads it (documents.show); this waits for that load. */
let showing: Promise<void> = Promise.resolve();
async function bringToFront(project: ProjectView): Promise<void> {
  app!.activate(project);
  await showing;
}
async function activate(project: ProjectView): Promise<void> {
  if (active === project) return;
  settingsTexts.delete(project.id);
  if (active) active.editorState = editor.state;
  // Unsaved edits stay with their tab until Save or Build: switching tabs writes nothing.
  active = project;
  await api.activate(project.id);
  if (!project.loaded) { project.text = project.diskText = project.startText = await api.read(project.id, "main.tex"); project.loaded = true; }
  editor.setState(project.editorState ?? (project.editorState = editor.createState(project.text)));
  editor.view.contentDOM.lang = writingLanguage(project);
  editor.setProjectFiles(project.files.filter(file => file.kind !== "folder").map(file => file.path));
  app?.selectPane("terminal");
  setWorkspace(); renderTree(); await loadPdf();
  rebuildCustomCommands(true);
  refreshCitations();
  await checkExternal(project);
}
/** Compare main.tex on disk with the editor after a change outside the editor: import it, or ask when the editor has unsaved edits. */
async function checkExternal(project: ProjectView): Promise<void> {
  if (!project.loaded || project.asking || project.building) return;
  let onDisk: string;
  try { onDisk = await api.read(project.id, "main.tex"); } catch { return; }
  const action = externalAction(onDisk, project.diskText, project.text);
  if (action === "none") { if (onDisk === project.text) project.diskText = onDisk; return; }
  if (action === "ask") {
    if (project !== active) return;
    project.asking = true;
    const choice = await askExternalChange("main.tex", forgeApp.identity.name).finally(() => { project.asking = false; });
    if (choice === "keep") { project.diskText = onDisk; report("Kept your version of main.tex; the next save replaces the outside one.", "warning", project); return; }
    onDisk = await api.read(project.id, "main.tex");
  }
  project.diskText = onDisk;
  project.text = onDisk;
  project.revision++;
  project.dirty = false;
  if (project === active) {
    importing = true;
    try { editor.replaceAll(onDisk); } finally { importing = false; }
    syncClassControls();
    editor.view.contentDOM.lang = writingLanguage(project);
    supportingViews.setLanguage(writingLanguage(project));
  } else project.editorState = null;
  renderTabs();
  report("main.tex was updated from outside LabForge. Undo restores the earlier text.", "info", project);
}
const conditionWatches = new WeakMap<ProjectView, ConditionWatch>();
/** Set once at startup: the warning when the TeX tools are missing, else empty. */
let texWarning = "";
/** The Messages link of that warning: its name is the link text and selecting it opens the download page. */
let texLink: { url: string } | null = null;
/** Puts the missing-TeX warning in a report's Messages, once (a standing condition). */
function warnTex(project: ProjectView): void {
  if (!texWarning) return;
  let watch = conditionWatches.get(project); if (!watch) conditionWatches.set(project, watch = new ConditionWatch());
  watch.update(app!.messages, [["tex-missing", "warning", texLink ? `${texWarning} Download it from ${texLink.url}.` : texWarning]]);
  if (project === active) updateStatus();
}
async function include(value: Snapshot): Promise<void> {
  const existing = projects().some(item => item.id === value.id);
  const project = updateSnapshot(value);
  // A new report goes after the active tab; the frame shows it, which activates it (documents.show).
  if (!existing) { pending.delete(project.id); app!.addDocument(project); }
  await bringToFront(project);
  warnTex(project);
  // Sent once, when the report opens: plots and tables whose data file changed since they were generated.
  const stale = existing ? [] : value.staleGenerated ?? [];
  // A standing condition: logged once under its key, and again only after it has been gone for 30 s (shell ConditionWatch).
  if (stale.length) {
    const text = stale.length === 1 ? `The data of ${stale[0]} changed or is missing since it was generated. Regenerate it to update it.`
      : `The data of ${stale.length} plots and tables changed or is missing since they were generated: ${stale.join(", ")}. Regenerate them to update them.`;
    let watch = conditionWatches.get(project); if (!watch) conditionWatches.set(project, watch = new ConditionWatch());
    watch.update(app!.messages, [["generated-data-stale", "warning", text]]);
    if (project === active) updateStatus();
  }
  // Reports made before the preamble held everything may still have these files; the class no longer reads them.
  const legacy = ["custom.tex", "custom-commands.tex"].filter(name => value.files.some(file => file.path === name));
  if (legacy.length && !existing) {
    let watch = conditionWatches.get(project); if (!watch) conditionWatches.set(project, watch = new ConditionWatch());
    watch.update(app!.messages, [["legacy-custom-files", "warning", `${legacy.join(" and ")} ${legacy.length === 1 ? "is" : "are"} no longer read. Move its settings and commands into the preamble of main.tex, above the main writing section, then remove ${legacy.length === 1 ? "the file" : "the files"}.`]]);
    if (project === active) updateStatus();
  }
}
async function create(): Promise<void> {
  // The plot colours a new report starts with: Settings › General › Plot colours, the frame's; each report keeps its own.
  const stored = app?.store.settings.dataPalette ?? "";
  // A palette stored under an earlier name takes the one closest to it.
  const chosen = dataPaletteIdOf(stored) ?? stored;
  const value = await api.create({ plotColors: plotColorChoices.some(choice => choice.id === chosen) ? chosen : "black" });
  if (!value) return;
  await include(value);
  editor.goToWriting(); editor.focus();
}
/** Restore drafts left in local storage by a previous crash. Normal saves and discarded closes clear them. */
async function restoreDrafts(): Promise<void> {
  const drafts = recovery.list();
  if (!drafts.length) return;
  const chosen = await askToRecover(drafts, forgeApp.identity.name);
  if (!chosen?.length) return;
  for (const draft of drafts.filter(item => chosen.includes(item.key))) {
    try {
      let project: ProjectView | undefined;
      if (draft.path && api.openPath) {
        await openReportAt(draft.path);
        project = projects().find(item => item.path === draft.path);
      } else if (!draft.path) {
        const value = await api.create();
        if (value) { await include(value); project = projects().find(item => item.id === value.id); }
      }
      if (!project) continue;
      await bringToFront(project);
      editor.replaceAll(draft.text);
      editor.focus();
      recovery.clear(draft.key);
      report(`Recovered unsaved changes in ${draft.name}.`, "info", project);
    } catch (error) { report(`Could not recover ${draft.name}: ${problemText(error)}`, "error"); }
  }
}
/** Open reports from the Open dialog; returns how many were opened. */
async function open(): Promise<number> {
  const files = await api.open();
  const only = projects().length === 1 ? projects()[0] : null;
  if (files.length && only && !only.archive && !only.dirty) await close(only);
  let opened = 0;
  for (const file of files) if (await openReportAt(file)) opened++;
  return opened;
}
async function saveText(project = active): Promise<boolean> {
  if (!project || !project.dirty) return true;
  if (project === active) tidyForSave(editor.view);
  try {
    // Trim trailing whitespace and Final newline as Settings › Editor says; the file keeps its own line ending.
    const written = savedText(project.text, project.diskText), before = project.diskText;
    project.diskText = written;
    try { if (written !== before) await api.write(project.id, "main.tex", written); }
    catch (error) { project.diskText = before; throw error; }
    if (project.archive && lfText(savedText(project.text, before)) === lfText(written)) project.dirty = false;
    renderTabs();
    return true;
  } catch (error) { report(`Could not save main.tex: ${problemText(error)}`, "error", project); return false; }
}
async function save(project = active, announce = true, as = false): Promise<boolean> {
  if (!project) return false;
  if (!(await saveText(project))) return false;
  if (!(await saveSupportingFiles(project))) return false;
  try {
    const result = await (as ? api.saveAs(project.id) : api.save(project.id));
    if (!result) return false;
    updateSnapshot(result);
    project.dirty = false;
    recovery.clear(project.id);
    renderTabs();
    if (announce) report("Report saved.", "info", project);
    checkReferences(project);
    if (prefs.buildOnSave && !api.preview && project === active && !project.building) void buildPdf();
    return true;
  } catch (error) { report(`Could not save the report: ${problemText(error)}`, "error", project); return false; }
}
const autosave = createAutosave<ProjectView>({
  choice: () => app?.store.settings.autosave ?? "off",
  canSave: project => !!project.path,
  save: project => save(project, false),
});
/**
 * Whether a report has work to lose (the shell's `hasUnsavedWork`, against what main.tex held when the report was first read,
 * not what was last written: Build PDF writes an untitled report's main.tex to its scratch folder):
 * a saved report while it is dirty, an untitled one only once its text differs from its start by more than whitespace,
 * or any supporting file with unsaved changes.
 */
function hasWork(project: ProjectView): boolean {
  const work = hasUnsavedWork({ path: project.path, dirty: project.dirty, text: project.text, startText: project.startText });
  return work || supportingViews.hasDirty(project.id);
}
/** Close a report's project, after asking about unsaved work; the frame then takes its tab away (documents.close, or close below). */
async function closeReport(project: ProjectView, ask = true): Promise<boolean> {
  if (ask && hasWork(project)) {
    const choice = await askToSave(project.name);
    if (choice === "cancel" || (choice === "save" && !(await save(project)))) return false;
  }
  try { await api.close(project.id); }
  catch (error) { report(`Could not close the report: ${problemText(error)}`, "error", project); return false; }
  // The frame shows the next tab, which activates it; the closed report's editor state is not kept.
  if (project === active) { pdfViewer.close(); active = null; }
  supportingViews.forget(project.id);
  autosave.forget(project);
  recovery.clear(project.id);
  for (const { pane, parts } of generatorPanes) { pane.forget(project.id); parts.forget(project.id); }
  return true;
}
async function close(project = active, ask = true): Promise<boolean> {
  if (!project) return true;
  if (!(await closeReport(project, ask))) return false;
  app?.removeDocument(project);
  return true;
}
/** Before an update downloads: save each report with unsaved work, or close it unsaved, as the close prompt asks. */
async function prepareForUpdate(): Promise<boolean> {
  for (const project of [...projects()]) {
    if (!hasWork(project)) continue;
    const choice = await askToSave(project.name);
    if (choice === "cancel") return false;
    if (!(choice === "save" ? await save(project) : await close(project, false))) return false;
  }
  syncEdited();
  return true;
}
function editorChanged(text: string): void {
  if (!active) return;
  active.text = text;
  active.revision++;
  scheduleCustomMain();
  scheduleNavigation();
  if (importing) return;
  // Edits stay dirty until Save, Build PDF or an enabled autosave writes them; closing or quitting asks first.
  active.dirty = true;
  recovery.keep({ key: active.id, name: active.name, path: active.path, text }, active.diskText);
  autosave.edited(active);
  renderPdfBuildState();
  renderTabs(); syncClassControls();
  const language = writingLanguage(active);
  editor.view.contentDOM.lang = language;
  supportingViews.setLanguage(language);
}
/** The text view that Find acts on: the focused file beside main.tex or Plots and Tables code, otherwise the editor. */
function findTarget(): Pick<LatexEditor, "openFind" | "findNext" | "findPrevious"> | null {
  const focus = document.activeElement && document.activeElement !== document.body ? document.activeElement : lastFocus;
  const side = supportingViews.focused() ?? (focus ? supportingViews.files(active?.id ?? "").find(file => file.root.contains(focus)) : undefined);
  if (side) return side.finder;
  const pane = focus ? generatorPanes.map(item => item.pane).find(candidate => candidate.ownsCode(focus) || candidate.finder.contains(focus)) : undefined;
  if (pane) return pane.finder;
  return active ? editor : null;
}
/** Undo, redo and clipboard act on a focused text field, otherwise on the editor (a toolbar click leaves focus on its button). */
function editAction(id: "undo" | "redo" | "cut" | "copy" | "paste"): void {
  const focused = document.activeElement;
  const side = supportingViews.focused() ?? (lastFocus ? supportingViews.files(active?.id ?? "").find(file => file.root.contains(lastFocus)) : undefined);
  if (side) {
    side.view.focus();
    if (id === "undo") undoSupporting(side.view);
    else if (id === "redo") redoSupporting(side.view);
    else document.execCommand(id);
    return;
  }
  const field = !editor.hasFocus && (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement || (focused instanceof HTMLElement && focused.isContentEditable));
  if (field) { document.execCommand(id); return; }
  if (!active) return;
  editor.focus();
  if (id === "undo") editor.undo();
  else if (id === "redo") editor.redo();
  else document.execCommand(id);
}
/** The Builder's class controls, kept in step with the class line of main.tex. */
const classControls: { preset?: HTMLButtonElement; language?: HTMLButtonElement; fontsize?: HTMLButtonElement; bibliography?: HTMLInputElement } = {};
function syncClassControls(): void {
  const options = active ? readClassOptions(active.text) : null;
  let unlisted = false;
  for (const key of ["preset", "language", "fontsize"] as const) {
    const select = classControls[key]; if (!select) continue;
    select.disabled = !options; select.setAttribute("aria-disabled", String(!options));
    // The class line changed elsewhere (typing, undo, a recovered draft): the field shows its value. A preset the field
    // does not list yet draws the section again, which lists it; a language or size the class lacks is left as shown.
    const value = options?.[key];
    if (value) try { setDropDownValue(select, value); } catch { if (key === "preset") unlisted = true; }
  }
  if (unlisted && classControls.preset?.isConnected) { renderTree(); return; }
  const bibliography = classControls.bibliography;
  if (bibliography) { bibliography.disabled = !options; bibliography.checked = options?.bibliography ?? false; }
  // Typing, undo or `plot default colors` may change plot-colors; redraw the dropdown only then.
  if (plotColorsShown?.field.isConnected && plotColorsShown.value !== currentPlotColors()) plotColorsShown.field.replaceWith(plotColorsField());
}
/** Edit the class line through the editor, so the change can be undone. Returns false when there is nothing to change. */
function setClassOptions(patch: Partial<ClassOptions>): boolean {
  if (!active) return false;
  const change = classLineChange(editor.text, patch);
  if (!change) return false;
  editor.replace(change.from, change.to, change.insert);
  return true;
}
function selectField(label: string, tooltip: string, choices: readonly (readonly [string, string])[], value: string, change: (value: string) => void): [HTMLLabelElement, HTMLButtonElement] {
  const select = createDropDown({ label, value, disabled: false, onChange: change,
    choices: choices.filter(([choice]) => choice !== "-").map(([choice, text]) => ({ type: "choice" as const, value: choice, label: text, colours: [] })) });
  const field = createFieldRow({ label, control: select, width: "fill", disabled: false });
  setTip(field, tooltip);
  return [field, select];
}
/** .settings.tex of each open report, read for the styles' plot colours; refreshed when the report is activated. */
const settingsTexts = new Map<string, string>();
let plotColorsShown: { field: HTMLLabelElement; value: string } | null = null;
/** The plot colours the open report has now, after its style and the preamble of main.tex. */
function currentPlotColors(): string {
  return active ? readPlotDefaults(active.text, settingsTexts.get(active.id) ?? "").get("colors")!.value : "black";
}
/** Builder › Plot colours: this report's plot-colors, written into the preamble of main.tex like `plot default colors`. */
function plotColorsField(): HTMLLabelElement {
  const project = active;
  const settings = project ? settingsTexts.get(project.id) : "";
  if (project && settings === undefined) void api.read(project.id, ".settings.tex").then(text => { settingsTexts.set(project.id, text); if (active === project) renderTree(); }).catch(() => settingsTexts.set(project.id, ""));
  const value = currentPlotColors();
  // A report with an earlier palette name shows the one that took its place.
  const shown = dataPaletteIdOf(value) ?? value;
  const choices = plotColorChoices.map(choice => ({ type: "choice" as const, value: choice.id, label: choice.name, colours: choice.swatches }));
  if (!choices.some(choice => choice.value === shown)) choices.push({ type: "choice", value: shown, label: `${shown} (not a palette)`, colours: [] });
  const select = createDropDown({ label: "Plot colours", choices, value: shown, disabled: !project || !readClassOptions(project.text), onChange: next => {
    if (!active || next === shown) return;
    const target = active;
    const text = setPlotDefault(editor.text, "colors", next);
    if (text === null) return;
    editor.applyText(text);
    void saveText(target);
  } });
  const field = createFieldRow({ label: "Plot colours", control: select, width: "fill", disabled: false });
  setTip(field, "Sets plot-colors in the preamble of main.tex: black line styles, or a palette's colours in turn.");
  plotColorsShown = { field, value };
  return field;
}
function renderTree(): void {
  const inspector = inspectorHost;
  if (!inspector) return;
  inspector.replaceChildren();
  const sections = new InspectorSections<InspectorKey>({ root: inspector, keys: ["build", "project", "files", "outline"],
    isOpen: key => inspectorSections[key], setOpen: (key, open) => { inspectorSections[key] = open; } });
  const layout = new InspectorLayout(sections, key => inspectorSections[key]);
  inspectorReveal = key => sections.reveal(key);
  // Build is the task (making and showing the PDF); the document's own settings follow it, then its files, then its outline.
  // While a build runs the same button cancels it: its label names what a click does next (toggle buttons).
  const hasPdf = !!active?.hasPdf;
  const { section: buildSection } = layout.workspace({ key: "build", noun: "Build", state: null, actions: [
    { label: active?.building ? "Cancel" : "Build PDF", primary: true, disabled: !active || !!api.preview, title: api.preview ? "Building needs the LabForge desktop app." : undefined,
      onClick: () => { if (active?.building) void cancelBuild(); else void buildPdf(); } },
    { label: "Open PDF", disabled: !hasPdf, title: hasPdf ? undefined : "Build the PDF first.",
      onClick: () => { if (active) void api.external(active.id, "main.pdf").catch(error => report(`Could not open the PDF: ${problemText(error)}`, "error")); } },
  ] });
  let builderValue = active?.builder ?? "xelatex";
  const builderSelect = createDropDown({ label: "PDF builder", disabled: false, value: builderValue,
    choices: [["xelatex", "XeLaTeX"], ["lualatex", "LuaLaTeX"]].map(([value, label]) => ({ type: "choice" as const, value, label, colours: [] })), onChange: value => {
    builderValue = value as ProjectBuilder;
    if (!active) return;
    const project = active;
    void api.configure(project.id, { builder: value as ProjectBuilder }).then(updateSnapshot).catch(error => { builderValue = project.builder; renderTree(); report(`Could not change the builder: ${problemText(error)}`, "error", project); });
  } });
  const builderField = createFieldRow({ label: "Builder", control: builderSelect, width: "fill", disabled: false });
  const previewField = createCheckbox({ label: "Preview PDF", checked: active?.pdfOpen ?? false, disabled: false, onChange: checked => { if (!active) return; active.pdfOpen = checked; void loadPdf(); } });
  buildSection.append(builderField, previewField);

  // The report's name is renamed here only (shell 1.5.5); a saved report keeps its .lfg file name.
  const named = active;
  const projectSection = layout.document({ key: "project" });
  const nameRow = createValueRow({ label: "Name", type: "text", value: named?.projectName ?? "", unit: null, editable: named ? "rename" : "no", step: null,
    width: named ? "fill" : null, disabled: !named, tip: null,
    onCommit: named ? value => {
      const name = String(value).trim();
      if (!name) { report("Name the report.", "error", named); return false; }
      void api.configure(named.id, { name }).then(snapshot => { updateSnapshot(snapshot); report(`Report renamed to ${name}.`, "info", named); }).catch(error => report(`Could not rename the report: ${problemText(error)}`, "error", named));
      return true;
    } : null });
  const definedPresets = active?.presets ?? ["default", "report", "thesis"];
  const selectedPreset = active ? readClassOptions(active.text)?.preset : null;
  const presetChoices: [string, string][] = definedPresets.map(name => [name, name[0].toUpperCase() + name.slice(1)]);
  if (selectedPreset && !definedPresets.includes(selectedPreset)) presetChoices.push([selectedPreset, `${selectedPreset} (not defined)`]);
  const [presetField, presetSelect] = selectField("Preset", "Sets preset= in the class line of main.tex.",
    presetChoices, selectedPreset ?? presetChoices[0][0], value => setClassOptions({ preset: value }));
  const [languageField, languageSelect] = selectField("Language", "Sets language= in the class line of main.tex.",
    [["greek", "Greek"], ["english", "English"]], readClassOptions(active?.text ?? "")?.language ?? "greek", value => setClassOptions({ language: value }));
  const [fontsizeField, fontsizeSelect] = selectField("Font size", "Sets fontsize= in the class line of main.tex.",
    fontSizes.map(size => [size, size.replace("pt", " pt")] as const), readClassOptions(active?.text ?? "")?.fontsize ?? "10pt", value => setClassOptions({ fontsize: value }));
  const bibliographyField = createCheckbox({ label: "Bibliography", checked: false, disabled: false, onChange: checked => setClassOptions({ bibliography: checked }) });
  setTip(bibliographyField, "Sets bibliography in the class line of main.tex; biber then reads references.bib.");
  const bibliography = bibliographyField.querySelector("input")!;
  Object.assign(classControls, { preset: presetSelect, language: languageSelect, fontsize: fontsizeSelect, bibliography });
  syncClassControls();
  projectSection.append(nameRow.element, presetField, languageField, fontsizeField, plotColorsField(), bibliographyField);

  const project = active;
  if (project && !collapsedFolders.has(project.id)) collapsedFolders.set(project.id, new Set());
  if (project && !selectedFiles.has(project.id)) selectedFiles.set(project.id, { path: null });
  const selection = project ? selectedFiles.get(project.id)! : { path: null };
  const newFile = async (folder: string): Promise<string | void> => {
    if (!project) return;
    const path = newEntryName("untitled.tex", folder, project.files);
    try { updateSnapshot(await api.write(project.id, path, "")); return path; } catch (error) { report(`Could not create ${path}: ${problemText(error)}`, "error", project); }
  };
  const newFolder = async (folder: string): Promise<string | void> => {
    if (!project) return;
    const path = newEntryName(api.platform === "win32" ? "New folder" : "untitled folder", folder, project.files);
    try { updateSnapshot(await api.mkdir(project.id, path)); return path; } catch (error) { report(`Could not create ${path}: ${problemText(error)}`, "error", project); }
  };
  // New entries go at the root, selected and ready to rename, as the tree's context menu makes them in a folder.
  const created = (path: string | void) => { if (path) { selection.path = path; renameWhenDrawn(path); renderTree(); } };
  const noReport = project ? undefined : "Open a report first.";
  const tree = layout.tree({ key: "files", noun: "Files", actions: [
    { label: "New file", disabled: !project, title: noReport, onClick: () => { void newFile("").then(created); } },
    { label: "New folder", disabled: !project, title: noReport, onClick: () => { void newFolder("").then(created); } },
    { label: "Add files…", disabled: !project, title: noReport ?? "Copies files into the report.", onClick: () => { if (project) void api.add(project.id, "").then(updateSnapshot).catch(error => report(`Could not add files: ${problemText(error)}`, "error", project)); } },
  ] });
  tree.showEmpty(treeIsEmpty(project?.files ?? [], prefs.files.showHidden));
  // The same preference as Settings › Files, View › Show hidden files and `files hidden on|off`; under the buttons, above the tree.
  const hiddenField = createCheckbox({ label: "Show hidden files", checked: prefs.files.showHidden, disabled: !project, onChange: checked => setFilesSettings({ showHidden: checked }) });
  setTip(hiddenField, "Lists dot files such as .settings.tex and .labforge.cls.");
  tree.list.before(hiddenField);
  renderFileArea(tree.list, project?.files ?? [], {
    enabled: !!project,
    settings: prefs.files,
    selection,
    collapsed: project ? collapsedFolders.get(project.id)! : new Set(),
    open: file => { if (project) void openSupportingFile(project, file.path).catch(error => report(`Could not open ${file.path}: ${problemText(error)}`, "error", project)); },
    trash: path => { if (project) void api.trash(project.id, path).then(value => { updateSnapshot(value); report(`Moved ${path} to the ${api.platform === "win32" ? "Recycle Bin" : "Trash"}.`, "info", project); }).catch(error => report(`Could not remove ${path}: ${problemText(error)}`, "error", project)); },
    reveal: path => { if (project) void api.reveal(project.id, path).catch(error => report(`Could not show ${path}: ${problemText(error)}`, "error", project)); },
    add: folder => { if (project) void api.add(project.id, folder).then(updateSnapshot).catch(error => report(`Could not add files: ${problemText(error)}`, "error", project)); },
    drop: (folder, dropped) => { if (project) void api.addDropped(project.id, folder, dropped).then(updateSnapshot).catch(error => report(`Could not add files: ${problemText(error)}`, "error", project)); },
    rename: (from, to) => { if (project) void api.rename(project.id, from, to).then(updateSnapshot).catch(error => report(`Could not rename ${from}: ${problemText(error)}`, "error", project)); },
    // New entries take the platform's first free name; the tree then renames them in place.
    newFile, newFolder,
    copy: (from, to) => { if (project) void api.copy(project.id, from, to).then(updateSnapshot).catch(error => report(`Could not copy ${from}: ${problemText(error)}`, "error", project)); },
    insert: text => { editor.insertAtCursor(text); },
    readText: path => api.read(project!.id, path),
    copyText: text => api.copyText(text),
    notice: text => report(text, "info", project ?? active),
    warn: text => report(text, "warning", project ?? active),
    problem: text => report(text, "error", project ?? active),
    editMain: () => editor.focus(),
    rerender: () => renderTree(),
    workspaceMenu: () => filesMenu(),
  });
  // The headings of main.tex; the list keeps itself current as the text and the caret change (editorOutline).
  const outline = layout.tree({ key: "outline", noun: "Outline", actions: [], empty: "No sections." });
  outline.showEmpty(false);
  outline.list.append(outlineList);
  // The Block section (block-form.ts) is switched off for now; with no host it draws nothing.

  // The browser preview names what the layout breaks (order, action rows, headings, density) in the console.
  if (api.preview) for (const text of Object.values(layout.problems({ hasContent: !!project })).flat()) console.warn(`Inspector layout: ${text}`);
}
function setFilesSettings(patch: Partial<FilesSettings>): void {
  updatePrefs({ files: { ...prefs.files, ...patch } });
  renderTree();
}
async function loadPdf(): Promise<void> {
  if (!active) return;
  const project = active;
  supportingViews.setPdfOpen(project.pdfOpen);
  renderPdfBuildState(project);
  $<HTMLElement>("pdf-side").style.width = `${project.pdfWidth}%`;
  pdfViewer.close();
  if (!project.hasPdf || !project.pdfOpen) return;
  try {
    const data = await api.pdf(project.id);
    if (project !== active || !project.pdfOpen || !data) return;
    const bytes = Uint8Array.from(atob(data), character => character.charCodeAt(0));
    await pdfViewer.open(bytes, project.pdfView, view => { project.pdfView = view; });
  } catch (error) { report(`Could not preview the PDF: ${problemText(error)}`, "error", project); }
}
/** Build the active report's PDF; returns the result as a sentence for the Terminal. */
async function cancelBuild(): Promise<string> {
  if (!active?.building) return "No build is running.";
  const stopped = await api.cancelBuild(active.id);
  return stopped ? "Cancelling the build." : "No build is running.";
}
/** Build the active report's PDF; returns the result as a sentence for the Terminal. `signal` (Ctrl+C in Terminal) cancels it. */
async function buildPdf(signal?: AbortSignal): Promise<string> {
  if (!active) return catalog.noDocumentMessage;
  const project = active;
  signal?.addEventListener("abort", () => { void api.cancelBuild(project.id); }, { once: true });
  if (!(await saveText(project))) return "Could not save main.tex, so the PDF was not built. See Messages.";
  if (!(await saveSupportingFiles(project))) return "Could not save a supporting file, so the PDF was not built. See Messages.";
  const builtText = project.text;
  const builtRevision = project.revision;
  project.building = true;
  renderPdfBuildState(project); renderStatus();
  try {
    const result = await api.build(project.id);
    project.hasPdf = result.hasPdf;
    project.pdfStale = result.stale;
    if (result.success) project.pdfBuiltRevision = builtRevision;
    project.pdfBuildState = result.success ? "succeeded" : result.cancelled ? "idle" : "failed";
    project.buildProblem = result.success || result.cancelled ? "" : result.issues.find(issue => issue.severity === "error")?.message ?? result.summary;
    const current = project.revision === builtRevision && project.text === builtText;
    if (current && project === active) editor.setBuildDiagnostics(result.issues);
    // Problems at a line of a file are the shell's diagnostics: a Messages line `main.tex:12` that opens the file there.
    const located = current ? result.issues.filter(issue => issue.file && issue.line) : [];
    problemReporter().report(located.map(issue => ({ file: issue.file!.replace(/^\.\//, ""), line: issue.line!, kind: issue.severity, text: issue.message })));
    for (const issue of result.issues) if (!located.includes(issue)) app!.messages.add(issue.severity, issue.file && issue.line ? `${issue.file}:${issue.line}: ${issue.message}` : issue.message);
    if (result.issues.length) updateStatus(result.issues[0].message, result.issues[0].severity);
    if (!current && result.issues.length) report("The report changed during the build. Build again to check the current text.", "warning", project);
    report(result.summary, result.success || result.cancelled ? "info" : "error", project);
    checkReferences(project);
    await loadPdf();
    return result.success ? "PDF built." : result.cancelled ? "Build cancelled." : "The PDF build failed. See Messages.";
  } catch (error) {
    const text = `Could not build the PDF: ${problemText(error)}`;
    project.pdfBuildState = "failed";
    project.buildProblem = text;
    report(text, "error", project);
    return text;
  } finally {
    project.building = false;
    if (project === active) { renderPdfBuildState(project); renderStatus(); }
  }
}
/** The tool search's field, disabled with the insert tools while no report is open. */
function setupInsertTools(): void {
  insertSearch = $("toolstrip").querySelector<HTMLInputElement>("#toolstrip-search input") ?? undefined;
  buildInsertFamilies();
  setInsertEnabled(false);
}
let insertSearch: HTMLInputElement | undefined;
let insertTools = new Map<string, InsertTool>();
let figuresShown = "";
/** The commands the report defines in main.tex, offered by completion, hover, Terminal and the toolbar's Custom commands menu. */
let customShown = "";
/** The report's .bib file: references.bib, or data/references.bib in older reports. */
function bibliographyPath(project: ProjectView): string | undefined {
  return ["references.bib", "data/references.bib"].find(path => project.files.some(file => file.path === path));
}
let citationsShown = "";
/** Gives `\cite{` the keys of the report's .bib file; an open .bib view is read as typed, a closed one when its size changes. */
function refreshCitations(): void {
  const project = active, path = project && bibliographyPath(project);
  if (!project || !path) { citationsShown = ""; setCitationSource(null); return; }
  const open = supportingViews.find(project.id, path);
  if (open) { citationsShown = ""; setCitationSource(open.view.state.doc.toString()); return; }
  const signature = `${project.id}:${path}:${project.files.find(file => file.path === path)!.size}`;
  if (signature === citationsShown) return;
  citationsShown = signature;
  void api.read(project.id, path).then(text => { if (active === project) setCitationSource(text); }).catch(() => { citationsShown = ""; setCitationSource(null); });
}
function rebuildCustomCommands(force = false): void {
  const project = active;
  setReportPackageSource(project?.text ?? "\\documentclass{.labforge}");
  const commands = project ? parseCustomCommands(project.text) : [];
  const signature = commands.map(command => `${command.name}:${command.snippet}`).join("|");
  setCustomCommands(commands);
  if (!force && signature === customShown) return;
  customShown = signature;
  buildInsertFamilies(); setInsertEnabled(!!project);
}
let customMainTimer: number | undefined;
/** Read the commands main.tex defines a moment after the text stops changing. */
function scheduleCustomMain(): void {
  if (customMainTimer) clearTimeout(customMainTimer);
  customMainTimer = window.setTimeout(() => rebuildCustomCommands(), 180);
}
/** Write a new command at the end of the preamble of main.tex, as one undoable edit. Returns the reason it cannot, or null. */
async function addCustomCommand(name: string, args: string, body: string, description: string): Promise<string | null> {
  const project = active;
  if (!project) return catalog.noDocumentMessage;
  const problem = commandProblem(name, args, body, word => !!findFrameworkCommand(word));
  if (problem) return problem;
  const added = addToPreamble(editor.text, commandDefinition(name, Number(args), body, description));
  if (!added) return "main.tex has no \\documentclass{.labforge} line. Add one to define commands.";
  editor.applyText(added.text, added.at);
  rebuildCustomCommands();
  await saveText(project);
  report(`Added \\${name} to the preamble of main.tex.`, "info", project);
  return null;
}
/** The form that defines a new command, opened under the Custom commands button. */
function newCommandForm(): void {
  // The toolbar draws the family's button and names it by its label.
  const button = $("toolstrip").querySelector<HTMLElement>('button[aria-label^="Custom commands"]');
  const box = button?.getBoundingClientRect();
  showFieldPopover(box?.left ?? 200, (box?.bottom ?? 40) + 2, "New command", [{ label: "Name", value: "" }, { label: "Arguments", value: "0" }, { label: "Description", value: "" }, { label: "Body", value: "" }],
    values => {
      const [name, args, description, body] = values.map(value => value.trim());
      const problem = commandProblem(name, args, body, word => !!findFrameworkCommand(word));
      if (problem) return { field: /name|exists/i.test(problem) ? 0 : /Arguments|number/.test(problem) ? 1 : 3, error: problem };
      void addCustomCommand(name, args, body, description).then(error => { if (error) report(error, "error"); });
      return null;
    });
}
/** A report command as a flyout tool: it writes once at the cursor (an action, never in use). */
const flyoutTool = (item: InsertTool) => ({ id: item.id, icon: item.icon, label: item.label, iconWidth: null, shortcut: null, disabled: false, use: "action" as const, active: false });
/** The tools of every family, for insertById; Figures follows the report's files and Custom commands its preamble. */
function buildInsertFamilies(): void {
  const files = active?.files ?? [];
  figuresShown = figureTools(files).map(item => item.id).join("\n");
  insertTools = new Map();
  for (const family of insertFamilies) {
    const tools = family.id === "insert-figures" ? figureTools(files) : family.tools;
    for (const item of tools) insertTools.set(item.id, item);
    if (family.id === "insert-figures") app?.toolbar.setFamilyTools(family.id, tools.map(flyoutTool));
  }
  const custom = customTools(getCustomCommands());
  for (const item of custom) insertTools.set(item.id, item);
  app?.toolbar.setFamilyTools("insert-custom", custom.map(flyoutTool));
}
function insertById(id: string): void {
  if (!active) return;
  if (id === "custom:new") { newCommandForm(); return; }
  if (id === "custom:goto") { if (!editor.revealPreamble()) report("main.tex has no \\documentclass{.labforge} line.", "warning"); return; }
  const standard = id.startsWith("std:") ? standardSnippet(id.slice(4)) : undefined;
  const item = insertTools.get(id);
  const snippet = standard ?? item?.snippet;
  if (snippet) editor.insertCommand(snippet);
}
const standardSnippet = (name: string): string | undefined => findFrameworkCommand(name)?.snippet;
function setInsertEnabled(open: boolean): void {
  for (const id of [...insertFamilies.map(family => family.id), "insert-custom"]) app?.toolbar.setEnabled(id, open);
  if (insertSearch) insertSearch.disabled = !open;
}
/**
 * View › Zoom in, Zoom out and Actual size step Settings › Editor › Font size, which every editor follows (the LaTeX
 * editor, the files beside it and the Plots and Tables code), in this window and in the other Forge apps.
 */
function zoomEditor(step: -1 | 0 | 1): void {
  const current = editorPreferences.get().fontSize;
  const index = EDITOR_FONT_SIZES.indexOf(current);
  const next = step === 0 ? EDITOR_PREFERENCE_DEFAULTS.fontSize : EDITOR_FONT_SIZES[Math.max(0, Math.min(EDITOR_FONT_SIZES.length - 1, index + step))];
  if (next !== current) editorPreferences.update({ fontSize: next });
}
/** LabForge's own text size (10 to 24 px, 14 by default) before the shell's Font size: moved once to the nearest size. */
function moveEditorSize(): void {
  const key = `${settingsStorageKey(forgeApp)}.editorsize.moved`;
  try {
    if (localStorage.getItem(key) !== null) return;
    localStorage.setItem(key, "1");
  } catch { return; }
  if (prefs.editorFontSize === 14) return;
  const nearest = [...EDITOR_FONT_SIZES].sort((a, b) => Math.abs(a - prefs.editorFontSize) - Math.abs(b - prefs.editorFontSize))[0];
  editorPreferences.update({ fontSize: nearest });
}
/** Change editor options: the shared ones in the shell's store, LabForge's own in its preferences. */
function setEditorSettings(patch: Partial<EditorSettings>): void {
  const own = Object.fromEntries(Object.entries(patch).filter(([key]) => key in latexEditorDefaults)) as Partial<LatexEditorOptions>;
  const shared = Object.fromEntries(Object.entries(patch).filter(([key]) => !(key in latexEditorDefaults))) as Partial<EditorPreferenceValues>;
  if (Object.keys(own).length) updatePrefs({ editor: { ...prefs.editor, ...own } });
  if (Object.keys(shared).length) editorPreferences.update(shared); else configureEditors();
}
/** Draw every editor with the current options; the shell's store calls it after each change, from any window or app. */
function configureEditors(): void {
  // The shared options redraw every editor by themselves (latexPreferences); LabForge's own follow here.
  editor.configure(editorSettings());
  editor.refresh();
  refreshMenu();
}
/** The element that last had focus, for commands chosen from a menu that takes the focus away. */
let lastFocus: Element | null = null;
document.addEventListener("focusin", event => { if (event.target instanceof Element && event.target !== document.body) lastFocus = event.target; });
/** Show project files in the file manager. */
function revealFiles(paths: string[]): void {
  const project = active;
  if (!project) return;
  for (const path of paths) void api.reveal(project.id, path).catch(error => report(`Could not show ${path}: ${problemText(error)}`, "error", project));
}
/** ZIP is the export of a report (File › Export…, the shell's export dialog); Save writes the .lfg itself. */
const ZIP: ExportFormat = { id: "zip", name: "ZIP archive", extensions: ["zip"], mime: "application/zip" };
async function exportZip(): Promise<void> {
  const project = active;
  if (!project) return;
  if (!api.exportZipBytes || !app?.desktop) { report("Exporting needs the LabForge desktop app.", "warning"); return; }
  const result = await exportFiles({ bridge: app.desktop as unknown as ExportBridge, formats: [ZIP], overwrite: "ask", protectedPaths: () => [] },
    [{ name: project.name, format: ZIP, bytes: () => api.exportZipBytes!(project.id) }]);
  if (result?.written[0]) report(`Exported ${result.written[0]}.`, "info", project);
}
/**
 * LabForge's own menu actions (app-menus.ts) and the standard ones it does itself: Edit and Find on the focused text,
 * the zooms on the editor's text size, Export as ZIP, and About and Licenses with the works LabForge includes. True when
 * handled; every other id (New, Open, Save, Close, the panels, Appearance, Settings, the other Help items) is the frame's.
 */
function runAction(id: string): boolean {
  const work = (task: () => unknown): true => {
    void Promise.resolve().then(task).catch(error => report(problemText(error), "error"));
    return true;
  };
  const report_ = active;
  // A report command chosen on the toolbar.
  if (insertTools.has(id) || id.startsWith("custom:") || id.startsWith("std:")) { insertById(id); return true; }
  switch (id) {
    case "file.show-contents": return work(() => report_ && api.contents(report_.id));
    case "file.show-in-finder": return work(() => revealFiles([supportingViews.focused()?.path ?? "main.tex"]));
    case "file.export": return work(exportZip);
    case "document.build":
      if (api.preview) { report("Building needs the LabForge desktop app.", "warning"); return true; }
      // The key that builds also cancels a running build.
      return work(() => active?.building ? cancelBuild() : buildPdf());
    case "document.show-in-pdf": return work(() => !api.preview && showInPdf());
    case "document.build-on-save": updatePrefs({ buildOnSave: !prefs.buildOnSave }); return true;
    case "edit.find": case "edit.replace": findTarget()?.openFind(id === "edit.replace"); return true;
    case "edit.findNext": findTarget()?.findNext(); return true;
    case "edit.findPrevious": findTarget()?.findPrevious(); return true;
    case "edit.goToLine": if (active) editor.gotoLine(); return true;
    case "edit.selectAll": selectAll(); return true;
    case "edit.toggleComment": if (active) { editor.focus(); editor.toggleComment(); } return true;
    case "edit.join-lines": if (active) { editor.focus(); editor.joinLines(); } return true;
    case "edit.sort-lines": if (active) { editor.focus(); editor.sortLines(); } return true;
    case "edit.trim-whitespace": if (active) { editor.focus(); editor.trimWhitespace(); } return true;
    case "edit.rename-label": if (active) renameLabelAtCursor(); return true;
    case "edit.undo": case "edit.redo": editAction(id === "edit.undo" ? "undo" : "redo"); return true;
    case "edit.cut": case "edit.copy": case "edit.paste": editAction(id.slice(5) as "cut" | "copy" | "paste"); return true;
    case "view.fold-all": if (active) editor.foldAll(); return true;
    case "view.unfold-all": if (active) editor.unfoldAll(); return true;
    case "view.wrap": setEditorSettings({ wrap: !editorSettings().wrap }); return true;
    case "view.hidden-files": setFilesSettings({ showHidden: !prefs.files.showHidden }); return true;
    case "view.pdf-follow": updatePrefs({ pdfFollow: !prefs.pdfFollow }); followed = 0; scheduleFollow(); return true;
    // The toolbar's Zoom out, Zoom in and Fit send their tool ids; for an editor, Fit is the default size.
    case "view.actualSize": case "fit": zoomEditor(0); return true;
    case "view.zoomIn": case "zoomIn": zoomEditor(1); return true;
    case "view.zoomOut": case "zoomOut": zoomEditor(-1); return true;
    case "writing.helper": if (app) showWritingHelper(app.info); return true;
    default: return false;
  }
}
/** Select all follows the focus: the Terminal's transcript or prompt, the editor's whole document, or the focused field. */
function selectAll(): void {
  // Choosing it from a drawn menu leaves the page with no focused element, so the last one that had focus is the target.
  const target = document.activeElement && document.activeElement !== document.body ? document.activeElement : lastFocus;
  if (target && $("terminal-pane").contains(target)) app?.terminal.selectAll();
  else if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) target.select();
  else if (editor.hasFocus || (target && $("editor-surface").contains(target))) editor.selectAll(); else {
    const side = supportingViews.focused() ?? (target ? supportingViews.files(active?.id ?? "").find(file => file.root.contains(target)) : undefined);
    if (side) { side.view.focus(); selectAllSupporting(side.view); } else document.execCommand("selectAll");
  }
}

/** Open the report at `file`, from File › Open recent or a drop on the window. A recent report that is gone leaves the list. */
async function openReportAt(file: string, recent = false): Promise<boolean> {
  if (!api.openPath) return false;
  try {
    let convertLegacy = false;
    if (await api.isLegacyArchive?.(file)) {
      const apply = await askToApply("Convert this older ZIP report?", ["LabForge will convert it to a package and keep the original ZIP beside it."],
        [["Format", "ZIP archive", "Package folder"]]);
      if (!apply) return false;
      convertLegacy = true;
    }
    const value = await api.openPath(file, convertLegacy);
    if (!value) return false;
    const only = projects().length === 1 ? projects()[0] : null;
    if (only && !only.archive && !only.dirty && only.id !== value.id) await close(only);
    await include(value);
    return true;
  } catch (error) {
    report(problemText(error), "error");
    return false;
  }
}
/** LabForge's own commands by name, as defined in commands.ts. */
const OWN_COMMANDS = new Map(APP_COMMANDS.map(command => [command.definition.name, command.definition]));
/**
 * The Terminal commands the frame leaves to LabForge, after their arguments were checked: goto, find and replace in the
 * focused file, the shell's `editor` preferences, and LabForge's own. Null leaves a command to the shell.
 */
async function appCommand(verb: string, arg: string, signal?: AbortSignal): Promise<ConsoleResult | null> {
  const args = arg ? arg.split(/\s+/) : [];
  if (verb === "goto" || verb === "find" || verb === "replace") {
    // goto, find and replace work in the focused supporting file, or else in main.tex.
    return runSharedCommand(verb, arg, {
      run: action => { runAction(action); }, actions: ACTIONS, hasDocument: !!active, noun: forgeApp.document.noun,
      productName: forgeApp.identity.name, version: __FORGE_VERSION__,
      editor: () => active ? editorTarget(supportingViews.focused()?.view ?? editor.view) : null,
    });
  }
  if (verb === "editor") return editorPreferenceCommand(arg ? `editor ${arg}` : "editor", editorPreferences);
  const own = OWN_COMMANDS.get(verb);
  if (!own) return null;
  if (own.document && !active) return { lines: [catalog.noDocumentMessage] };
  if (verb === "health") return healthCommand(arg, health);
  if (latexToggles.some(item => item.name === verb)) {
    const result = latexOptionCommand(verb, args, prefs.editor);
    if (!result) return null;
    if (result.patch?.commandLanguage && (api.preview || !["darwin", "win32"].includes(api.platform))) return { lines: ["English input for LaTeX commands needs the LabForge desktop app on macOS or Windows."] };
    if (result.patch) setEditorSettings(result.patch);
    return { lines: result.lines };
  }
  if ((verb === "files" && args[0] === "hidden") || verb === "hidden") {
    if (verb === "files") args.shift();
    if (!args.length) return { lines: [`Hidden files are ${prefs.files.showHidden ? "shown" : "hidden"}.`] };
    const show = args[0] === "on";
    if (prefs.files.showHidden === show) return { lines: [`Hidden files are already ${show ? "shown" : "hidden"}.`] };
    setFilesSettings({ showHidden: show }); return { lines: [show ? "Hidden files shown." : "Hidden files hidden."] };
  }
  if (verb === "tabs") {
    const open = projects();
    return { lines: open.length ? open.map((project, index) => ({ type: "numbered" as const, number: index + 1, label: project.name, comment: [project === active ? "active" : "", project.dirty ? "unsaved" : ""].filter(Boolean).join(", ") })) : [`No ${forgeApp.document.tabs.noun} tabs open.`] };
  }
  if (!active) return { lines: [catalog.noDocumentMessage] };
  if (verb === "latex" && args[0] === "new") {
    const added = await addCustomCommand(args[1], args[2], args.slice(3).join(" "), "");
    return { lines: [added ?? `Added \\${args[1]} to the preamble of main.tex.`] };
  }
  if (verb === "latex") {
    if (arg === "packages") setReportPackageSource(active.text);
    const lines = latexHelp(arg);
    return { lines: lines ?? [`Unknown report command: ${arg}. Type latex to list them.`] };
  }
  if (verb === "tab") {
    const target = projects()[Number(arg) - 1];
    if (!target) return { lines: [`There is no report ${arg}. Type tabs to list them.`] };
    await bringToFront(target);
    return { lines: [`Switched to ${target.name}.`] };
  }
  if (verb === "pdf" && args[0] === "follow") {
    if (args[1]) { updatePrefs({ pdfFollow: args[1] === "on" }); followed = 0; scheduleFollow(); }
    return { lines: [`PDF follows cursor is ${prefs.pdfFollow ? "on" : "off"}.`] };
  }
  if (verb === "pdf") { active.pdfOpen = true; renderTree(); await loadPdf(); return { lines: ["Showing PDF preview."] }; }
  if (verb === "build" && args[0] === "save") {
    if (args[1]) updatePrefs({ buildOnSave: args[1] === "on" });
    return { lines: [`Build on save is ${prefs.buildOnSave ? "on" : "off"}.`] };
  }
  if (verb === "relabel") {
    const [from, to] = args;
    const problem = renameProblem(from, to);
    if (problem) return { lines: [problem] };
    return { lines: [applyRename(from, to)] };
  }
  if (verb === "build") {
    if (api.preview) return { lines: ["Building needs the LabForge desktop app."] };
    return { lines: [await buildPdf(signal)] };
  }
  if (verb === "cancel") {
    if (api.preview) return { lines: ["Building needs the LabForge desktop app."] };
    return { lines: [await cancelBuild()] };
  }
  if (verb === "finder") {
    const manager = api.platform === "win32" ? "File Explorer" : "Finder";
    if (api.preview) return { lines: [`Showing files in ${manager} needs the LabForge desktop app.`] };
    if (!arg) { await api.contents(active.id); return { lines: [`Showing the report in ${manager}.`] }; }
    const open = ["main.tex", ...supportingViews.files(active.id).map(file => file.path)];
    const paths = arg.toLowerCase() === "all" ? open : [arg];
    const missing = paths.find(path => !active!.files.some(file => file.path === path && file.kind !== "folder"));
    if (missing) return { lines: [`There is no file ${missing}. Type files to list them.`] };
    revealFiles(paths);
    return { lines: [`Showing ${paths.length === 1 ? paths[0] : `${paths.length} files`} in ${manager}.`] };
  }
  if (verb === "files") {
    const visible = active.files.filter(file => file.kind !== "folder" && (prefs.files.showHidden || !file.hidden));
    return { lines: visible.length ? visible.map((file, index) => ({ type: "numbered" as const, number: index + 1, label: file.path, comment: file.kind })) : ["No files."] };
  }
  if (verb === "preset" || verb === "language" || verb === "bibliography") return classCommand(verb, arg);
  if (verb === "plots" || verb === "tables") {
    try { return await generatorCommand(verb, args); }
    catch (error) { return { lines: [problemText(error)] }; }
  }
  if (verb === "plot" || verb === "table") {
    // The shell's itemCommand makes list and remove; the report's files are read first, since its items are synchronous.
    try { generatorTerminal.items[verb] = await api.generated(active.id, verb); }
    catch (error) { return { lines: [problemText(error)] }; }
    return generatorCommands[verb].run(arg);
  }
  if (verb === "status") {
    const count = active.files.filter(file => file.kind !== "folder" && !file.hidden).length;
    return { lines: [`${active.name}: ${count} ${count === 1 ? "file" : "files"}${active.dirty ? ", unsaved changes" : ""}.`] };
  }
  return null;
}

/** What the Plots and Tables panes need from the app: the active report's data files, its desktop calls and Messages. */
function generatorApp(): GeneratorApp {
  const share = (key: "generatorOptionsShare" | "generatorCodeShare", value: number) => { settingsStore.updateSettings({ [key]: value }); for (const { pane } of generatorPanes) pane.applyLayout(); };
  return {
    desktop: !api.preview,
    project: () => active?.id ?? null,
    dataFiles,
    pickSource: () => active ? api.pickSpreadsheet(active.id) : Promise.resolve(null),
    sheets: source => active ? api.sheets(active.id, source) : Promise.resolve([]),
    code: settings => api.generatedCode(active!.id, settings),
    build: (kind, code, keys) => api.previewGenerated(active!.id, kind, code, keys),
    pages: pdfPages,
    save: async (kind, code, source, keys) => {
      const project = active!;
      try {
        const file = await api.saveGenerated(project.id, kind, code, source);
        report(`Saved ${file}. Write ${includeLine(kind, file.slice(kind.length + 2), keys)} in main.tex to show it.`, "info", project);
      } catch (error) { report(`Could not save the ${kind}: ${problemText(error)}`, "error", project); }
    },
    problem: text => report(text, "error"),
    tabSize: () => editorSettings().tabSize,
    language: [latexLanguage, syntaxHighlighting(latexHighlight)],
    // The Code tile follows the centre editor's options, text size included.
    editorOptions: latexPreferences(),
    shares: {
      optionsShare: () => prefs.generatorOptionsShare, saveOptionsShare: value => share("generatorOptionsShare", value),
      codeShare: () => prefs.generatorCodeShare, saveCodeShare: value => share("generatorCodeShare", value),
    },
  };
}
/** The message of an error, without the prefix Electron adds to errors from the desktop side. */
function problemText(error: unknown): string {
  const text = String(error).replace(/^Error: Error invoking remote method '[^']+': /, "").replace(/^Error: /, "");
  return /[.!?]$/.test(text) ? text : `${text}.`;
}
/** `plots`, `tables`, `plot …` and `table …`: listings, new plots and tables, regenerate, removal, plot defaults and table format. */
async function generatorCommand(verb: "plots" | "tables" | "plot" | "table", args: string[]): Promise<ConsoleResult> {
  const project = active!;
  const kind = verb.startsWith("plot") ? "plot" : "table";
  const folder = `${kind}s`;
  const items = await api.generated(project.id, kind);
  if (verb === "plots" || verb === "tables") {
    if (!items.length) return { lines: [`No ${folder} yet. Add one with ${kind} add.`] };
    return { lines: items.map((item, index) => ({ type: "numbered" as const, number: index + 1, label: item.file, comment: listingComment(item) })) };
  }
  if (api.preview) return { lines: [`${kind === "plot" ? "Plots" : "Tables"} need the LabForge desktop app.`] };
  const [action, target, ...rest] = args;
  if (action === "add") {
    const settings = kind === "plot" ? plotFromArguments(args.slice(1)) : tableFromArguments(args.slice(1));
    if (typeof settings === "string") return { lines: [settings] };
    const file = await api.createGenerated(project.id, settings);
    const name = file.slice(folder.length + 1);
    return { lines: [`Saved ${file}. Write ${includeLine(kind, name, "")} in main.tex to show it.`] };
  }
  if (kind === "plot" && action === "defaults") {
    const values = readPlotDefaults(editor.text, await api.read(project.id, ".settings.tex"));
    return { lines: plotDefaults.map(item => { const value = values.get(item.key)!; return { type: "entry" as const, label: item.key, comment: value.custom ? `${value.value}, report override` : value.value }; }) };
  }
  if (kind === "plot" && action === "default") {
    if (!target) return { lines: [`Plot defaults: ${plotDefaults.map(item => item.key).join(", ")}. Type plot defaults to see their values.`] };
    const spec = plotDefaults.find(item => item.key === target.replace(/^plot-/, ""));
    if (!spec) return { lines: [`Unknown plot default: ${target}. Type plot defaults to list them.`] };
    const current = readPlotDefaults(editor.text, await api.read(project.id, ".settings.tex")).get(spec.key)!;
    if (!rest.length) return { lines: [`plot-${spec.key} is ${current.value}${current.custom ? " (report override)" : " (class default)"}.`] };
    const value = rest.join(" ");
    if (!spec.pattern.test(value)) return { lines: [`plot-${spec.key} takes ${spec.hint}.`] };
    if (current.custom && current.value === value) return { lines: [`plot-${spec.key} is already ${value}.`] };
    const next = setPlotDefault(editor.text, spec.key, value);
    if (next === null) return { lines: ["main.tex has no \\documentclass{.labforge} line. Add one to set plot defaults."] };
    // The default is written into the preamble of main.tex as one undoable edit, and saved so the previews read it.
    editor.applyText(next);
    await saveText(project);
    return { lines: [`plot-${spec.key} set to ${value} in the preamble of main.tex.`] };
  }
  if (action === "regenerate" && target === "all") {
    const files = items.filter(item => item.settings).map(item => item.file);
    if (!files.length) return { lines: [`No ${folder} to regenerate: none has LabForge settings.`] };
    return { lines: regenerateLines(await api.regenerate(project.id, files)) };
  }
  const item = findGenerated(items, target ?? "");
  if (!item) return { lines: [`No ${kind} ${target}. Type ${folder} to list them.`] };
  if (action === "open") { await api.external(project.id, item.file); return { lines: [`Opened ${item.file}.`] }; }
  if (action === "regenerate") return { lines: regenerateLines(await api.regenerate(project.id, [item.file])) };
  // header, align and smart: tables written by LabForge only.
  const settings = item.settings;
  if (!settings || settings.kind !== "table") return { lines: [`${item.file} has no LabForge settings line, so its format cannot be changed here. Edit the file instead.`] };
  const value = rest[0];
  if (action === "header" || action === "smart") {
    const current = action === "header" ? settings.header : smartOn(settings.smart);
    const name = action === "header" ? "Header row" : "Smart formatting";
    if (!value) return { lines: [`${name} is ${current ? "on" : "off"} for ${item.file}.`] };
    if ((value === "on") === current) return { lines: [`${name} is already ${value} for ${item.file}.`] };
    const next: GeneratorSettings = action === "header" ? { ...settings, header: value === "on" } : { ...settings, smart: value === "on" };
    await api.rewriteGenerated(project.id, item.file, next);
    return { lines: [`${name} turned ${value} for ${item.file}; the table was written again from its settings.`] };
  }
  const text = await api.read(project.id, item.file);
  const written = tableColumns(/\\(?:begin\{labtable\}|tablecolumns)\{([^{}]*)\}/.exec(text)?.[1] ?? "") ?? [];
  const columns = rest.join(" ");
  if (!columns) return { lines: [`Columns of ${item.file} are ${written.join(" ") || "unknown"}${settings.columns ? "" : " (automatic)"}.`] };
  const wanted = columns === "auto" ? [] : tableColumns(columns) ?? [];
  if (columns !== "auto" && wanted.length !== written.length) return { lines: [`${item.file} has ${written.length} columns; give ${written.length} letters, such as ${"lcr".repeat(written.length).slice(0, written.length)}, each with an optional width such as c[2].`] };
  const next: GeneratorSettings = { ...settings };
  if (columns === "auto") delete next.columns; else next.columns = wanted.join(" ");
  await api.rewriteGenerated(project.id, item.file, next);
  return { lines: [columns === "auto" ? `Columns of ${item.file} follow the data file again.` : `Columns of ${item.file} set to ${next.columns}.`] };
}
generatorTerminal.remove = async item => {
  const project = active!;
  if (api.preview) return `Plots and tables need the LabForge desktop app.`;
  const file = item.file;
  updateSnapshot(await api.trash(project.id, file));
  return `Moved ${file} to the ${api.platform === "win32" ? "Recycle Bin" : "Trash"}.`;
};
generatorTerminal.extra = async (kind, words) => {
  try { return await generatorCommand(kind, words); }
  catch (error) { return { lines: [problemText(error)] }; }
};
function regenerateLines(results: { file: string; changed?: boolean; error?: string }[]): string[] {
  return results.map(result => result.error ? `${result.file} was not regenerated: ${problemText(result.error)}` : result.changed ? `${result.file} regenerated.` : `${result.file} is already current.`);
}
/** `preset`, `language` and `bibliography` show or set an option of the class line of main.tex. */
function classCommand(verb: "preset" | "language" | "bibliography", arg: string): ConsoleResult {
  const options = readClassOptions(editor.text);
  if (!options) return { lines: ["main.tex has no \\documentclass{.labforge} line. Add one to use this command."] };
  const name = verb[0].toUpperCase() + verb.slice(1);
  const current = verb === "bibliography" ? (options.bibliography ? "on" : "off") : options[verb];
  if (!arg) return { lines: [`${name} is ${current}.`] };
  if (verb === "preset" && !active?.presets.includes(arg)) return { lines: [`Preset ${arg} is not defined in .settings.tex. Add a \\labforgepreset{${arg}}{...} block there first.`] };
  if (arg === current) return { lines: [`${name} is already ${arg}.`] };
  setClassOptions(verb === "bibliography" ? { bibliography: arg === "on" } : { [verb]: arg });
  return { lines: [`${name} set to ${arg}.`] };
}
function setupPdfSplitter(): void {
  const split = $("pdf-split");
  setTip(split, "Sets the width of the side views.");
  split.addEventListener("pointerdown", event => {
    if (!active) return;
    split.setPointerCapture(event.pointerId);
    const start = event.clientX; const width = active.pdfWidth;
    const move = (next: PointerEvent) => { if (!active) return; active.pdfWidth = Math.max(25, Math.min(75, width - (next.clientX - start) / $("writing-workspace").clientWidth * 100)); $("pdf-side").style.width = `${active.pdfWidth}%`; };
    const stop = () => { split.removeEventListener("pointermove", move); split.removeEventListener("pointerup", stop); };
    split.addEventListener("pointermove", move); split.addEventListener("pointerup", stop);
  });
  split.addEventListener("keydown", event => {
    if (!active || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault(); active.pdfWidth = Math.max(25, Math.min(75, active.pdfWidth + (event.key === "ArrowLeft" ? 2 : -2))); $("pdf-side").style.width = `${active.pdfWidth}%`;
  });
}
/**
 * The welcome page's backdrop: the text of `assets/welcome.tex`, laid out and coloured exactly as the editor draws it (same gutter, text size,
 * bracket colours), so opening a report changes nothing but the fade. Faded out behind the actions.
 */
function welcomeSketch(): HTMLElement {
  const lines = __LABFORGE_WELCOME__.replace(/\r\n/g, "\n").trimEnd().split("\n");
  const whole = lines.join("\n");
  const depths = new Map(bracketDepths(whole, 0, whole.length));
  const backdrop = document.createElement("div");
  backdrop.className = "empty-backdrop"; backdrop.setAttribute("aria-hidden", "true");
  const sketch = document.createElement("div");
  sketch.className = "empty-sketch";
  let offset = 0;
  const brackets = editorPreferences.get();
  lines.forEach((text, index) => {
    const row = document.createElement("div");
    const number = document.createElement("span"); number.className = "empty-sketch-number"; number.textContent = String(index + 1);
    row.append(number);
    // One class list per character (token colour, bracket colour), joined into runs of equal classes.
    const classes: string[] = [];
    for (const run of latexRuns(text)) for (let i = 0; i < run.text.length; i++) classes.push(run.kind ? `syntax-${run.kind}` : "");
    for (let i = 0; i < text.length; i++) {
      const depth = depths.get(offset + i);
      if (depth === undefined) continue;
      classes[i] = [brackets.bracketColours ? `cm-bracket-${depth % 3 + 1}` : "", brackets.dimBrackets ? `cm-bracket-dim-${Math.min(depth, 5) + 1}` : "", classes[i]].filter(Boolean).join(" ");
    }
    for (let i = 0; i < text.length;) {
      let j = i; while (j < text.length && classes[j] === classes[i]) j++;
      if (!classes[i]) row.append(text.slice(i, j));
      else { const span = document.createElement("span"); span.className = classes[i]; span.textContent = text.slice(i, j); row.append(span); }
      i = j;
    }
    offset += text.length + 1;
    sketch.append(row);
  });
  backdrop.append(sketch);
  return backdrop;
}
/** Tells the backdrop where the welcome title, buttons and hint are (`--welcome-box-*`, in px from its top left), so its fade is measured from them and not from the page. */
function trackWelcomeBox(welcome: HTMLElement, backdrop: HTMLElement): void {
  const measure = (): void => {
    const area = backdrop.getBoundingClientRect();
    const boxes = [...welcome.children].filter(child => child !== backdrop).map(child => child.getBoundingClientRect()).filter(box => box.width && box.height);
    if (!area.width || !boxes.length) return;
    const left = Math.min(...boxes.map(box => box.left)), right = Math.max(...boxes.map(box => box.right));
    const top = Math.min(...boxes.map(box => box.top)), bottom = Math.max(...boxes.map(box => box.bottom));
    const set = (name: string, value: number) => backdrop.style.setProperty(name, `${Math.round(value)}px`);
    set("--welcome-box-width", right - left); set("--welcome-box-height", bottom - top);
    set("--welcome-box-x", (left + right) / 2 - area.left); set("--welcome-box-y", (top + bottom) / 2 - area.top);
  };
  const observer = new ResizeObserver(measure);
  observer.observe(backdrop);
  for (const child of welcome.children) if (child !== backdrop) observer.observe(child);
  measure();
}
/** The Stage: main.tex in the LaTeX editor, the files beside it, and the PDF preview, drawn once into the frame's element. */
function mountStage(host: HTMLElement): void {
  host.innerHTML = __LABFORGE_CENTER__;
  findBar = createFindBar("LaTeX source");
  // The menus' keys, read with a report open (the view items carry none on the welcome screen).
  const shortcuts = collectShortcuts(menuNodes(true));
  // Find tile tips name the action and its shortcut; the shell's tips read the bare ids (`replace`, `findNext`, `findPrevious`).
  applyFindTips(findBar, new Map(shortcuts.map(item => [item.id.replace(/^edit\./, ""), item.key])));
  pdfViewer = new PdfViewer(() => { if (!active) return; active.pdfOpen = false; renderTree(); void loadPdf(); });
  pdfViewer.onSource = (page, x, y) => { void jumpFromPdf(page, x, y); };
  supportingViews = new SupportingViews(
    file => { if (active) { renderTabs(); if (file.path === bibliographyPath(active)) refreshCitations(); } }, file => { void closeSupportingView(file); }, file => { revealFiles([file.path]); });
  editor = new LatexEditor({
    parent: $("editor-surface"),
    // Menu accelerators reach the frame's handler, so the editor does not bind them (CodeMirror binds Mod-i, for one).
    reservedKeys: shortcuts.map(item => item.key),
    findBar,
    settings: editorSettings(),
    onChange: text => editorChanged(text),
    extensions: [editorOutline(outlineList, stateHeadings, "No sections.")],
    onCommandInputSource: action => api.commandInputSource(action),
    onCommandInputContext: active => api.commandInputContext(active),
    onSelection: () => { renderStatus(); scheduleNavigation(); scheduleFollow(); },
    onCodeClick: offset => followCode(offset),
    contextMenu: () => editorMenu(),
  });
  setupPdfSplitter();
}

app = createApp<ProjectView>(PROFILE, {
  menuBar: MENU_BAR, settings: SETTINGS, logo: __LABFORGE_LOGO__.trimEnd(), version: __FORGE_VERSION__,
  commands: { catalog, actions: ACTIONS, items: ITEMS, shared: SHARED, workspace: WORKSPACE },
  // A report is a project in the main process; LabForge opens and adds its tab itself, so create and open give none back.
  documents: {
    create: async () => { await create(); return null; },
    open: async path => { if (path) await openReportAt(path, true); else await open(); return null; },
    save: async (project, as) => { await save(project, true, as); },
    close: project => closeReport(project),
    show: project => { if (project) showing = activate(project); else if (active) { active = null; setWorkspace(); } },
  },
  stage: mountStage,
  inspector: host => { inspectorHost = host; },
  // Plots and Tables, between Terminal and Messages: options on the left, code and preview on the right.
  consolePanes: (["plot", "table"] as const).map(kind => {
    let pane: GeneratorPane | undefined;
    return {
      name: `${kind}s`, kind: "menu" as const,
      mount: (host: HTMLElement) => {
        const parts = generatorPaneHost(kind, generatorApp(), () => pane?.redraw());
        pane = new GeneratorPane(host, parts.host);
        generatorPanes.push({ pane, parts, files: "" });
      },
      onSelect: () => pane?.applyLayout(),
    };
  }),
  run: id => runAction(id),
  // Select all is LabForge's own: it follows the focus (selectAll), in the drawn menus, the page's keys and the macOS menu.
  menuState: () => ({ hasSelection: false, claim: ["edit.selectAll"] }),
  command: (verb, arg, signal) => appCommand(verb, arg, signal),
  // The report command families and Custom commands, after the shell's tools; Figures and Custom commands follow the
  // report (setFamilyTools). Choosing one writes it at the cursor (run).
  toolbar: { groups: [[...insertFamilies.map(family => ({ type: "group" as const, id: family.id, label: family.label, tools: (family.id === "insert-figures" ? figureTools([]) : family.tools).map(flyoutTool) })),
    { type: "group" as const, id: "insert-custom", label: "Custom commands", tools: customTools([]).map(flyoutTool) }]],
    search: { name: "commands", search: query => searchCommands(query, active?.files ?? [], getCustomCommands()).map(hit => ({ id: hit.id, label: hit.label, category: hit.category })), onSelect: id => insertById(id) } },
  status: () => frameStatus(),
  settingsHosts: { editor: editorPreferences, health },
  // Settings › General › Plot colours: Black for print, then the shell's sets (frame setting dataPalette).
  dataPalette: plotPaletteRow,
  openProblem: location => { void openLocation(location); },
  about: { sections: ABOUT_SECTIONS, included: INCLUDED_WORKS },
});

async function boot(frame: ForgeApp<ProjectView>): Promise<void> {
  window.addEventListener("blur", () => autosave.blurred([...projects()]));
  window.addEventListener("unload", () => health.dispose(), { once: true });
  // The welcome page's backdrop: the LaTeX of assets/welcome.tex as the editor draws it.
  const welcome = $("empty-state");
  if (welcome) { const backdrop = welcomeSketch(); welcome.prepend(backdrop); trackWelcomeBox(welcome, backdrop); }
  // Reports dropped from Finder or File Explorer open, one after another; the file tree takes the drops made on it.
  const pathFor = api.pathForFile ?? frame.desktop?.pathForFile;
  if (pathFor) attachFileDrop($("center"), { accept: [".lfg"], label: "Drop a report to open it.", pathFor: file => pathFor(file),
    onRefused: text => report(text, "error"),
    onFiles: async dropped => { for (const item of dropped) if (item.path) await openReportAt(item.path); } });
  setupInsertTools();
  moveEditorSize();
  refreshMenu();
  editorPreferences.subscribe(configureEditors);
  frame.store.onSettingsChange(() => editor.refreshDiagnosticColors());
  // Plot colours chosen before the frame kept them move once into the frame's settings.
  if (oldPlotColours) frame.store.updateSettings({ dataPalette: oldPlotColours });
  // The words added to LabForge's own dictionary before the shell's spelling move once into the personal dictionary.
  const movedKey = `${settingsStorageKey(forgeApp)}.spelling.moved`;
  try {
    if (api.legacyWords && localStorage.getItem(movedKey) === null) {
      for (const word of await api.legacyWords()) addToDictionary(editorPreferences, word);
      localStorage.setItem(movedKey, "1");
    }
  } catch { /* No storage, or no words file: nothing to move. */ }
  api.onOpened(value => { void include(value); });
  api.onOpenRequest?.(file => { void openReportAt(file); });
  api.onChanged(value => {
    const hadPdf = projects().find(item => item.id === value.id)?.hasPdf ?? false;
    const project = updateSnapshot(value);
    if (project === active && !hadPdf && value.hasPdf && !value.building) void loadPdf();
    void checkExternal(project); void checkSupportingExternal(project);
  });
  api.onError((_id, error) => report(problemText(error), "error"));
  // The window closes with unsaved work only after each report is saved or let go (the bridge's close request).
  window.forge?.onCloseRequest(() => { void (async () => { for (const project of [...projects()]) if (!(await close(project))) { window.forge?.closeCancelled(); return; } window.forge?.closeWindow(); })(); });
  // Checked before the first report opens, so its Messages show the warning at once.
  try { const tex = await api.checkTex("xelatex"); texWarning = tex.ok ? "" : tex.message; texLink = tex.ok ? null : { url: tex.url }; } catch { texWarning = ""; }
  for (const value of await api.listOpen()) await include(value);
  if (!projects().length) setWorkspace();
  await restoreDrafts();
}
void boot(app).catch(error => { const empty = document.getElementById("empty-state"); if (empty) empty.textContent = `LabForge could not start: ${String(error)}`; });

