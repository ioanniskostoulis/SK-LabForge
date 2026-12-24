// Licensed under the GNU General Public License v2 or later. See LICENSE.
import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeTheme, screen, shell, utilityProcess } from "electron";
import * as fs from "node:fs";
import * as childProcess from "node:child_process";
import { readdir, writeFile } from "node:fs/promises";
import * as path from "node:path";
import { randomUUID } from "node:crypto";
import { createNativeMenuTemplate } from "forge-shell/desktop/native-menu";
import { forwardFullScreen } from "forge-shell/desktop/full-screen";
import { appWindows, installSettingsWindow, ownerWindow, sendMenuCommand } from "forge-shell/desktop/settings-window";
import { DARK_WINDOW_BACKGROUND, registerTitleBarIpc, usesNativeMenu, windowChrome } from "forge-shell/desktop/title-bar";
import { registerUpdater } from "forge-shell/desktop/updater";
import { registerExportIpc } from "forge-shell/desktop/export-main";
import type { ExportFormat } from "forge-shell/app/export-plan";
import { untitledName } from "forge-shell/app/documents";
import { markPackageFolder, nodePackageFolderIo, packageFolderOf, packageOpenerExtension } from "forge-shell/desktop/package-folder";
import { forgeApp } from "../app/profile";
import type { MenuNode } from "forge-shell/app/menus";
import { registerShellMainIpc } from "forge-shell/desktop/ipc-main";
import { DesktopWindowState } from "forge-shell/desktop/window-state";
import { registerSpelling, spellingPaths } from "forge-shell/desktop/spelling-main";
import { rememberFolders } from "forge-shell/desktop/dialog-folders";
import { registerRecentFilesIpc } from "forge-shell/desktop/recent-files";
import { relocateProject, addProjectFile, closeProjectArchive, copyProjectFile, createProjectFolder, createUntitledProject, createPlainProject, addMissingClass, migrateProjectDotFiles, migrateProjectStyles, refreshProjectClass, usesLabForgeClass, writeFileIndex, listProjectFiles, openProjectArchive, isLegacyArchive, convertLegacyArchive, exportProjectZipBytes, readProjectSettings, readProjectText, removableProjectPath, renameProjectFile, resolveProjectFile, saveProjectArchiveAs, updateProjectSettings, writeProjectText, type ProjectArchive, type ProjectBuilder } from "../engine/project-archive";
import { buildProjectPdf } from "../engine/tex-build";
import { sweepWorkingFolders, syncTexFolder } from "../engine/build-folder";
import { pdfAt, sourceAt } from "../engine/synctex";
import { checkTex, isTexDownload } from "../engine/tex-check";
import { dataFile, generatedCode, listBeside, listGenerated, regenerate, saveGenerated, type GeneratedKind } from "../engine/generated-files";
import { spreadsheetExtensions } from "../engine/project-paths";
import type { GeneratorSettings } from "../engine/generators";
import { previewGenerated } from "../engine/generated-preview";
import { sheetNames } from "../engine/spreadsheets";
import { presetNames } from "../app/document-class";
import { isOutsideLink } from "../app/pdf-links";
import { openAppFolders } from "forge-shell/desktop/app-folders";
import { storageArguments } from "forge-shell/desktop/storage-files";
import { sharedSettingsFileArgument, storedAppearanceIn } from "forge-shell/desktop/shared-settings-file";
import { openSplash, SPLASH_STEPS, type SplashElectron, type SplashHandle } from "forge-shell/desktop/splash";

// =====================================================================================================================
// GIVEN VALUES                                                                                    @anchor desktop.given
// Window sizes, delays and the report file filter; the app folders, the open reports and the state of its window.
// =====================================================================================================================
/** The window's first size and its smallest, in pixels. */
const WINDOW_WIDTH_PX = 1480;
const WINDOW_HEIGHT_PX = 920;
const MIN_WIDTH_PX = 860;
const MIN_HEIGHT_PX = 560;
/** How long a report's folder rests after a change made outside LabForge before its files are listed again, in ms. */
const WATCH_SETTLE_MS = 450;
/** How long the CI launch check waits after the page has loaded before it captures the window, in ms (FORGE_CAPTURE_DELAY sets another). */
const CAPTURE_DELAY_MS = 5000;
/** The Open and Save dialogs' filter for a report. */
const REPORT_FILTERS = [{ name: "LabForge report", extensions: ["lfg"] }];
/** The development server's address in a development run; a packaged app loads its own files. */
const devUrl = !app.isPackaged ? process.env.FORGE_DEV_URL : undefined;
// The application's folders, under its legal name in the family folder; an unpackaged run keeps its data in the
// project's build folder, apart from the installed app's (forge-shell app-folders).
const folders = openAppFolders(app, { name: forgeApp.identity.name, legalName: forgeApp.identity.productName, development: app.isPackaged ? null : path.join(__dirname, "../data") });
// The file dialogs open where they were last used, and Open recent follows files that were renamed or moved.
const dialogs = rememberFolders(dialog, { file: path.join(folders.state, "dialog-folders.json") });
const recentFiles = registerRecentFilesIpc(ipcMain, { file: path.join(folders.state, "recent-files.json") });

type Session = { id: string; project: ProjectArchive; watcher: fs.FSWatcher | null; watchTimer: NodeJS.Timeout | null; building: boolean; pdfStale: boolean; abort?: AbortController;
  /** The folder is gone from its place and the page was told; its files are then the last ones listed. */
  missing: boolean; files: ReturnType<typeof listProjectFiles> };
const sessions = new Map<string, Session>();
const exportFormats: ExportFormat[] = [{ id: "zip", name: "ZIP archive", extensions: ["zip"], mime: "application/zip" }];
/** The report folder's extension, from the profile (lfg). */
const extension = forgeApp.document.extension;
let window: BrowserWindow | null = null;
let activeId: string | null = null;
let pendingFile: string | null = null;
/**
 * The shell's window state: whether the page has unsaved work (the bridge's setEdited), the close it confirmed
 * (closeWindow) and a quit under way (an update, or Quit), which finishes once the window has closed.
 */
const windowState = new DesktopWindowState();
/** A close prompt is open in the page; a second close waits for its answer. */
let closeRequested = false;
type InputSourceBridge = { begin(handle?: Buffer): boolean; restore(): boolean };
let inputSourceBridge: InputSourceBridge | null | undefined;
let commandEditorActive = false;
/** The splash, until the first window takes over from it. */
let splash: SplashHandle | null = null;

// =====================================================================================================================
// REPORT PATHS                                                                             @anchor desktop.report-paths
// Where a report, its template and its spreadsheets are, and which launch arguments name a report.
// =====================================================================================================================
/** An open report continues in another folder. */
/** The folder that holds the report file, where spreadsheets are read from; none until the report is saved. */
function beside(session: Session): string | undefined { return session.project.archive ? path.dirname(session.project.archive) : undefined; }
/** Where the report template and class are: the app's resources when packaged (`framework`, `templates`), the repository's `assets` folder otherwise. */
function resourceFolder(...parts: string[]): string {
  return path.join(app.isPackaged ? process.resourcesPath : path.resolve(__dirname, "../../assets"), ...parts);
}
/** A path from Open, a launch or a drop: a double-clicked opener (`Report.lfgproj`) opens its package (`Report.lfg`). */
const reportPath = (file: string): string => packageFolderOf(file, extension);
/** Whether a launch argument names a report or the opener inside one. */
const isReportArgument = (arg: string): boolean => { const name = arg.toLowerCase().replace(/[\\/]+$/, ""); return name.endsWith(`.${extension}`) || name.endsWith(`.${packageOpenerExtension(extension)}`); };

// =====================================================================================================================
// REPORT SESSIONS                                                                              @anchor desktop.sessions
// One session per open report: its folder, watcher and build state, whether the folder is still where it was, and the
// snapshot the page draws.
// =====================================================================================================================
/** The open report with this id; an error when it was closed. */
function openSession(id: string): Session {
  const session = sessions.get(id);
  if (!session) throw new Error("That report is not open.");
  return session;
}
/** An open report whose folder is in place, for everything that reads or writes it. */
async function selected(id: string): Promise<Session> {
  const session = openSession(id);
  if (!(await inPlace(session))) throw new Error(missingText(session));
  return session;
}
const missingText = ({ project }: Session): string => `${path.basename(project.root)} is no longer in ${path.dirname(project.root)}. Your text is still here: Save asks where the report is now.`;
async function relocate(session: Session, folder: string): Promise<void> {
  relocateProject(session.project, folder);
  session.missing = false;
  await watch(session);
  app.addRecentDocument(session.project.root);
}
/**
 * Whether the report's folder is where it was. One renamed or moved is followed (the shell finds it); for one that was
 * deleted the page is told once, and its text stays open.
 */
async function inPlace(session: Session): Promise<boolean> {
  const { project } = session;
  const root = project.root;
  // An unsaved report is in LabForge's own folder. A build keeps the folder it started in; the report is looked for
  // when it ends.
  if (!project.archive || session.building) return fs.existsSync(root);
  // Asked even when the folder is there: another report may have taken the old name.
  const now = await recentFiles.find(root);
  if (!sessions.has(session.id)) return false;
  // The report continued elsewhere, or began to build, while the shell looked.
  if (project.root !== root || session.building) return inPlace(session);
  if (now.state === "renamed") { await relocate(session, now.path); return true; }
  if (now.state === "present") {
    // Put back, or restored as a new folder.
    if (session.missing) { session.missing = false; await watch(session); }
    return true;
  }
  if (now.state === "gone" && !session.missing) { session.missing = true; window?.webContents.send("project:error", session.id, missingText(session)); }
  return false;
}
/** The report as the page draws it: its name, builder, files, spreadsheets beside it, presets and build state. */
function snapshot(session: Session) {
  const { project } = session; const settings = readProjectSettings(project);
  const styleFile = path.join(project.root, ".settings.tex");
  return { id: session.id, name: project.archive ? path.basename(project.archive) : settings.name, projectName: settings.name, builder: settings.builder, archive: project.archive,
    files: session.files = fs.existsSync(project.root) ? listProjectFiles(project) : session.files, inputs: listBeside(beside(session)), presets: fs.existsSync(styleFile) ? presetNames(fs.readFileSync(styleFile, "utf8")) : ["default"],
    hasPdf: fs.existsSync(path.join(project.root, "main.pdf")), building: session.building, pdfStale: session.pdfStale };
}
/** A change to a file of the report leaves a PDF that is there behind it. */
function markPdfStale(session: Session): void { session.pdfStale ||= fs.existsSync(path.join(session.project.root, "main.pdf")); }
/** Tells the page the report changed, once its folder is known to be in place. */
async function notify(session: Session): Promise<void> { if (await inPlace(session)) window?.webContents.send("project:changed", snapshot(session)); }
/** Reports the project's files again after a change made outside LabForge, such as in Finder or another editor. */
async function watch(session: Session): Promise<void> {
  if (session.project.archive) await recentFiles.opened(session.project.root);
  if (!sessions.has(session.id)) return;
  session.watcher?.close();
  try {
    session.watcher = fs.watch(session.project.root, { recursive: true }, (_event, name) => {
      if (session.building || (name && (name.split(/[\\/]/)[0] === ".build" || name === ".labforge-files.tex"))) return;
      if (name === ".settings.tex" || name === "settings.tex") markPdfStale(session);
      if (session.watchTimer) clearTimeout(session.watchTimer);
      session.watchTimer = setTimeout(() => void notify(session), WATCH_SETTLE_MS);
    });
    // Windows reports a watched folder that was deleted as an error of the watcher.
    session.watcher.on("error", () => { session.watcher?.close(); session.watcher = null; if (sessions.has(session.id)) void notify(session); });
  } catch { session.watcher = null; }
}
/** A report opened or created joins the open ones and becomes the active one; one already open is activated instead. */
async function include(project: ProjectArchive): Promise<ReturnType<typeof snapshot>> {
  const already = project.archive ? [...sessions.values()].find(item => item.project.archive === project.archive) : undefined;
  if (already) { closeProjectArchive(project); activeId = already.id; return snapshot(already); }
  const session: Session = { id: randomUUID(), project, watcher: null, watchTimer: null, building: false, pdfStale: false, missing: false, files: [] };
  sessions.set(session.id, session);
  activeId = session.id;
  await watch(session);
  return snapshot(session);
}
/** Opens a report by its path: converts an older ZIP archive when the page confirmed it, then brings its styles and class up to date. */
async function open(file: string, convertLegacy = false): Promise<Awaited<ReturnType<typeof include>> & { staleGenerated?: string[] }> {
  const absolute = path.resolve(reportPath(file));
  // An open report that was renamed or moved first continues where it is now, with its unsaved text.
  for (const item of [...sessions.values()]) await inPlace(item);
  const already = [...sessions.values()].find(item => item.project.archive === absolute);
  if (already) { activeId = already.id; return snapshot(already); }
  if (fs.existsSync(absolute) && isLegacyArchive(absolute)) {
    if (!convertLegacy) throw new Error("This report is an older ZIP archive and needs confirmation before conversion.");
    convertLegacyArchive(absolute);
  }
  const project = openProjectArchive(absolute);
  migrateProjectDotFiles(project);
  migrateProjectStyles(project, resourceFolder("templates", "report", "settings.tex"));
  refreshProjectClass(project, resourceFolder("framework"));
  app.addRecentDocument(absolute);
  return { ...await include(project), staleGenerated: staleGenerated(project.root, project.archive ? path.dirname(project.archive) : undefined) };
}
/** Generated plots and tables whose data file changed or is missing, for the note shown when a report opens. */
function staleGenerated(root: string, base?: string): string[] {
  try { return [...listGenerated(root, "plot", base), ...listGenerated(root, "table", base)].filter(item => item.stale || item.missing.length).map(item => item.file); }
  catch { return []; }
}
/** Closes a report: its watcher stops, its archive closes, and another open report becomes the active one. */
function dispose(session: Session): void {
  if (session.watchTimer) clearTimeout(session.watchTimer);
  session.watcher?.close();
  closeProjectArchive(session.project);
  sessions.delete(session.id);
  if (activeId === session.id) activeId = sessions.keys().next().value ?? null;
}
/** Give a saved report's folder its opener and, on Windows, its icon; an icon is a nicety and never fails a save. */
function markReport(session: Session): void {
  if (!session.project.archive) return;
  try { markPackageFolder(session.project.archive, { extension, icon: process.execPath, infoTip: forgeApp.desktop.document.description, io: nodePackageFolderIo(fs, childProcess) }); }
  catch { /* A folder that cannot take the marks still opens through File › Open. */ }
}

// =====================================================================================================================
// SPELLING WORDS AND COMMAND INPUT SOURCE                                                         @anchor desktop.input
// Words added before the shell's spelling, and the keyboard input source switched while a LaTeX command is typed.
// =====================================================================================================================
/* Spelling is the shell's (registerSpelling, below). The words added before it, kept in this file, move once into the
   personal dictionary of the editor preferences (`spell:legacy-words`). */
const addedWordsFile = () => path.join(folders.data, "spelling-words.txt");
function addedWords(): string[] {
  try { return fs.readFileSync(addedWordsFile(), "utf8").split(/\r?\n/).filter(Boolean); } catch { return []; }
}
/** Complete the switch in Electron's process before the next key can arrive. */
function commandInputSource(action: "begin" | "restore"): boolean {
  if (process.platform !== "darwin" && process.platform !== "win32") return false;
  if (inputSourceBridge === undefined) {
    const name = process.platform === "win32" ? "win-input-source.node" : "mac-input-source.node";
    const addon = app.isPackaged ? path.join(process.resourcesPath, "native", name) : path.resolve(__dirname, "../native", name);
    try { inputSourceBridge = require(addon) as InputSourceBridge; }
    catch { inputSourceBridge = null; }
  }
  if (!inputSourceBridge) return false;
  if (action === "restore") return inputSourceBridge.restore();
  return inputSourceBridge.begin(process.platform === "win32" ? window?.getNativeWindowHandle() : undefined);
}

// =====================================================================================================================
// WINDOW AND MENU                                                                                @anchor desktop.window
// The native menu bar from the page's menus, and the one report window with its close prompt, splash hand-off and
// launch capture.
// =====================================================================================================================
/** The native menu bar, from the menus the page draws (the shell's `setMenu`). */
function installMenu(nodes: MenuNode[]): void {
  // Windows draws the menus in the page, beside the native window controls; no native menu bar is installed.
  if (!usesNativeMenu(process.platform)) { Menu.setApplicationMenu(null); return; }
  const template = createNativeMenuTemplate(nodes, { productName: forgeApp.identity.productName, isMac: process.platform === "darwin", isPackaged: app.isPackaged,
    // With Settings in front, Close, Undo and Redo act on it; a click with no window in front goes to LabForge's own.
    onCommand: (id, win) => sendMenuCommand((win as BrowserWindow | undefined) ?? window, id) });
  Menu.setApplicationMenu(Menu.buildFromTemplate(template as Electron.MenuItemConstructorOptions[]));
}
/** Opens the report window; the first is shown by the splash, later ones when they are ready. */
function createWindow(): void {
  window = new BrowserWindow({ width: WINDOW_WIDTH_PX, height: WINDOW_HEIGHT_PX, minWidth: MIN_WIDTH_PX, minHeight: MIN_HEIGHT_PX, title: "LabForge", show: false, backgroundColor: DARK_WINDOW_BACKGROUND,
    ...windowChrome(process.platform),
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false, sandbox: false, spellcheck: false,
      // The settings every installed child app shares (forge-shell shared-settings-file).
      additionalArguments: [sharedSettingsFileArgument(folders.sharedSettings), ...storageArguments(folders)] } });
  splash?.follow(window);
  // This runs before the backslash reaches CodeMirror. The renderer must not
  // synchronously wait for a system source change triggered from its key event.
  window.webContents.on("before-input-event", (_event, input) => {
    if (commandEditorActive && input.type === "keyDown" && input.key === "\\" && !input.meta && !input.control) commandInputSource("begin");
  });
  if (devUrl) void window.loadURL(new URL("/index.html", devUrl).href);
  else void window.loadFile(path.join(__dirname, "../app/index.html"));
  // The contents are destroyed by the time the window has closed, so their id is read now.
  const contentsId = window.webContents.id;
  // With unsaved work the page asks first (the bridge's onCloseRequest), then answers closeWindow or closeCancelled.
  window.on("close", event => {
    if (!windowState.needsClosePrompt(contentsId)) return;
    event.preventDefault();
    if (!closeRequested) { closeRequested = true; window?.webContents.send("closeRequest"); }
  });
  window.on("closed", () => {
    exportIpc.forget(contentsId); window = null; closeRequested = false;
    // The window owns the open reports: they close with it, as they did when the page closed each one.
    for (const session of [...sessions.values()]) dispose(session);
    if (windowState.closed(contentsId, appWindows(BrowserWindow.getAllWindows()).length)) app.quit();
  });
  window.on("blur", () => { commandEditorActive = false; commandInputSource("restore"); });
  // Shown once the page has painted in its saved appearance, so no window colour flashes first.
  // The first window is shown by the splash once the 史 is written; later windows show when ready.
  window.once("ready-to-show", () => {
    const first = splash;
    splash = null;
    if (first && window) void first.handOff(window); else window?.show();
  });
  // macOS full screen has no window buttons: the shell then moves the tools to the left edge.
  forwardFullScreen(window);
  window.webContents.on("did-finish-load", () => {
    if (pendingFile) {
      window?.webContents.send("project:open-request", pendingFile);
      pendingFile = null;
    }
  });
  // Settings opens in a window of its own. Links in the Help dialogs (About, Licenses) and in the PDF preview open with
  // target="_blank": web links go to the default browser, mail links to the mail app, and any other address is refused.
  installSettingsWindow(window, { platform: process.platform, ipc: ipcMain, screen, boundsFile: path.join(folders.state, "settings-window.json"),
    openExternal: url => { if (isOutsideLink(url)) void shell.openExternal(url); } });
  // CI launch check: FORGE_CAPTURE names a PNG to write once the page has loaded and settled.
  const capture = process.env.FORGE_CAPTURE;
  if (capture) {
    const target = window;
    target.webContents.once("did-finish-load", () => setTimeout(async () => {
      try {
        const image = await target.webContents.capturePage();
        // Publish only the complete PNG: CI polls for its existence before opening it.
        fs.writeFileSync(`${capture}.tmp`, image.toPNG());
        fs.renameSync(`${capture}.tmp`, capture);
        console.log(`capture: wrote ${capture}`);
      } catch (error) {
        console.error(`capture: ${String(error)}`);
      }
    }, Number(process.env.FORGE_CAPTURE_DELAY ?? CAPTURE_DELAY_MS)));
  }
}

// =====================================================================================================================
// REPORT IPC                                                                                 @anchor desktop.report-ipc
// Open, save, locate, configure and close reports, and read, write, add, open and remove their files.
// =====================================================================================================================
ipcMain.handle("project:list-open", () => [...sessions.values()].map(snapshot));
ipcMain.handle("project:new", async (_event, options?: { plotColors?: unknown; bibStyle?: unknown; paperSize?: unknown; plain?: unknown }) => {
  if (options?.plain === true) return include(createPlainProject(untitledName([...sessions.values()].map(snapshot))));
  const plotColors = typeof options?.plotColors === "string" ? options.plotColors : undefined;
  const start = {
    ...(typeof options?.bibStyle === "string" ? { bibStyle: options.bibStyle } : {}),
    ...(typeof options?.paperSize === "string" ? { paperSize: options.paperSize } : {}),
  };
  return include(createUntitledProject(untitledName([...sessions.values()].map(snapshot)), resourceFolder("templates", "report"), resourceFolder("framework"), plotColors, start));
});
ipcMain.handle("project:open", async () => {
  // Windows cannot choose files and folders in one dialog; a .lfg there is a folder.
  const choice = await dialogs.showOpenDialog(window!, { title: "Open LabForge report", properties: [...(process.platform === "win32" ? [] : ["openFile" as const]), "openDirectory", "multiSelections"], filters: process.platform === "win32" ? [] : REPORT_FILTERS });
  return choice.canceled ? [] : choice.filePaths;
});
ipcMain.handle("project:is-legacy", (_event, file: string) => typeof file === "string" && fs.existsSync(file) && isLegacyArchive(file));
/** Opens a report by its path after any legacy conversion choice was made in the page. */
ipcMain.handle("project:open-path", async (_event, file: string, convertLegacy = false) => {
  if (typeof file !== "string" || !isReportArgument(file)) throw new Error("Only LabForge reports (.lfg) open from Open recent.");
  if (!fs.existsSync(file)) throw new Error(`${path.basename(file)} is no longer there. It was removed from Open recent.`);
  return open(file, convertLegacy === true);
});
ipcMain.handle("project:export-bytes", async (_event, id: string) => exportProjectZipBytes((await selected(id)).project));
ipcMain.handle("project:activate", (_event, id: string) => { activeId = openSession(id).id; return snapshot(openSession(id)); });
/** Before a save: true when the report is in place, its new state when the person showed where it is now, null when it is still missing. */
ipcMain.handle("project:locate", async (_event, id: string, ask: boolean) => {
  const session = openSession(id);
  if (await inPlace(session)) return true;
  if (!ask || session.building) return null;
  const choice = await dialogs.showOpenDialog(window!, { title: "Find the report", message: `Where is ${path.basename(session.project.root)} now?`, defaultPath: path.dirname(session.project.root),
    properties: [...(process.platform === "win32" ? [] : ["openFile" as const]), "openDirectory"], filters: process.platform === "win32" ? [] : REPORT_FILTERS });
  if (choice.canceled || !choice.filePaths[0]) return null;
  const folder = path.resolve(reportPath(choice.filePaths[0]));
  if ([...sessions.values()].some(item => item !== session && item.project.archive === folder)) throw new Error("That report is open in another tab.");
  await relocate(session, folder);
  return snapshot(session);
});
ipcMain.handle("project:save", async (_event, id: string) => {
  const session = await selected(id);
  if (!session.project.archive) {
    const choice = await dialogs.showSaveDialog(window!, { title: "Save LabForge report", defaultPath: `${readProjectSettings(session.project).name}.lfg`, filters: REPORT_FILTERS });
    if (choice.canceled || !choice.filePath) return null;
    saveProjectArchiveAs(session.project, choice.filePath.toLowerCase().endsWith(".lfg") ? choice.filePath : `${choice.filePath}.lfg`);
    if (session.project.archive) app.addRecentDocument(session.project.archive);
    await watch(session);
  }
  markReport(session);
  await notify(session);
  return snapshot(session);
});
/** File › Save as: the report is copied to a new .lfg and continues there; the earlier one keeps its last saved state. */
ipcMain.handle("project:save-as", async (_event, id: string) => {
  const session = await selected(id);
  const name = session.project.archive ? path.basename(session.project.archive) : `${readProjectSettings(session.project).name}.lfg`;
  const choice = await dialogs.showSaveDialog(window!, { title: "Save LabForge report as", defaultPath: name, filters: REPORT_FILTERS });
  if (choice.canceled || !choice.filePath) return null;
  const target = choice.filePath.toLowerCase().endsWith(".lfg") ? choice.filePath : `${choice.filePath}.lfg`;
  if ([...sessions.values()].some(item => item.project.archive === path.resolve(target))) throw new Error("That report is open. Close it first.");
  saveProjectArchiveAs(session.project, target);
  if (session.project.archive) app.addRecentDocument(session.project.archive);
  await watch(session);
  markReport(session);
  await notify(session);
  return snapshot(session);
});
ipcMain.handle("project:configure", async (_event, id: string, patch: { name?: string; builder?: ProjectBuilder }) => {
  const session = await selected(id); updateProjectSettings(session.project, patch); await notify(session); return snapshot(session);
});
ipcMain.handle("project:close", (_event, id: string) => { dispose(openSession(id)); return true; });
ipcMain.handle("project:files", async (_event, id: string) => listProjectFiles((await selected(id)).project));
ipcMain.handle("project:read", async (_event, id: string, file: string) => readProjectText((await selected(id)).project, file));
ipcMain.handle("project:write", async (_event, id: string, file: string, content: string) => { const session = await selected(id); writeProjectText(session.project, file, content); markPdfStale(session); await notify(session); return snapshot(session); });
ipcMain.handle("project:rename", async (_event, id: string, from: string, to: string) => { const session = await selected(id); renameProjectFile(session.project, from, to); markPdfStale(session); await notify(session); return snapshot(session); });
ipcMain.handle("project:mkdir", async (_event, id: string, folder: string) => { const session = await selected(id); createProjectFolder(session.project, folder); await notify(session); return snapshot(session); });
ipcMain.handle("project:copy", async (_event, id: string, from: string, to: string) => { const session = await selected(id); copyProjectFile(session.project, from, to); markPdfStale(session); await notify(session); return snapshot(session); });
ipcMain.handle("project:add", async (_event, id: string, folder: string) => {
  const choice = await dialogs.showOpenDialog(window!, { title: "Add files to report", properties: ["openFile", "multiSelections"] });
  if (choice.canceled) return snapshot(await selected(id));
  const session = await selected(id);
  for (const file of choice.filePaths) addProjectFile(session.project, file, folder);
  markPdfStale(session);
  await notify(session);
  return snapshot(session);
});
ipcMain.handle("project:add-paths", async (_event, id: string, folder: string, paths: string[]) => {
  const session = await selected(id);
  for (const file of paths) addProjectFile(session.project, file, folder);
  markPdfStale(session);
  await notify(session);
  return snapshot(session);
});
ipcMain.handle("project:external", async (_event, id: string, file: string) => {
  const target = resolveProjectFile((await selected(id)).project, file);
  if (!fs.statSync(target).isFile()) throw new Error("This project file is unavailable.");
  const result = await shell.openPath(target);
  if (result) throw new Error(result);
});
ipcMain.handle("project:reveal", async (_event, id: string, file: string) => {
  const target = resolveProjectFile((await selected(id)).project, file);
  if (!fs.existsSync(target)) throw new Error("This project file is unavailable.");
  shell.showItemInFolder(target);
});
/** Moves a file or folder of the report to the system Trash, so it stays recoverable. */
ipcMain.handle("project:trash", async (_event, id: string, file: string) => {
  const session = await selected(id);
  await shell.trashItem(removableProjectPath(session.project, file));
  markPdfStale(session);
  await notify(session);
  return snapshot(session);
});
/**
 * Shows the inside of the report in the file manager. On macOS main.tex is revealed, which gives the package a Finder
 * window of its own; opening the package would start LabForge, and Finder refuses it from `open -a Finder`. Elsewhere
 * a package is revealed and any other folder is opened.
 */
ipcMain.handle("project:contents", async (_event, id: string) => {
  const { root } = (await selected(id)).project;
  const main = path.join(root, "main.tex");
  if (process.platform === "darwin" && fs.existsSync(main)) { shell.showItemInFolder(main); return; }
  if (path.extname(root).toLowerCase() === ".lfg") { shell.showItemInFolder(root); return; }
  const result = await shell.openPath(root);
  if (result) throw new Error(result);
});

// =====================================================================================================================
// GENERATED FILES IPC                                                                     @anchor desktop.generated-ipc
// Plots and tables generated from spreadsheets: their sheets, code, files, regeneration and previews.
// =====================================================================================================================
ipcMain.handle("generated:sheets", async (_event, id: string, source: string) => { const session = await selected(id); return sheetNames(dataFile(session.project.root, source, beside(session))); });
ipcMain.handle("generated:code", async (_event, id: string, settings: GeneratorSettings) => { const session = await selected(id); return generatedCode(session.project.root, settings, beside(session)); });
/** Saves code as shown in a pane under plots/ or tables/ with the next automatic name, and returns its project path. */
ipcMain.handle("generated:save", async (_event, id: string, kind: GeneratedKind, code: string, source?: string) => {
  const session = await selected(id);
  const name = saveGenerated(session.project.root, kind, code, source);
  await notify(session);
  return `${kind === "plot" ? "plots" : "tables"}/${name}`;
});
/** Choose any spreadsheet; it is named relative to the folder of the report file, or by its full path in an unsaved report. */
ipcMain.handle("generated:pick", async (_event, id: string) => {
  const session = await selected(id);
  const base = beside(session);
  const choice = await dialogs.showOpenDialog(window!, { title: "Choose a spreadsheet", ...(base ? { defaultPath: base } : {}), properties: ["openFile"],
    filters: [{ name: "Spreadsheets", extensions: spreadsheetExtensions.map(extension => extension.slice(1)) }] });
  if (choice.canceled || !choice.filePaths[0]) return null;
  return base ? path.relative(base, choice.filePaths[0]).split(path.sep).join("/") : choice.filePaths[0];
});
ipcMain.handle("generated:list", async (_event, id: string, kind: GeneratedKind) => { const session = await selected(id); return listGenerated(session.project.root, kind, beside(session)); });
/** Regenerates the data blocks of each file; a failure is returned with its file so the others still run. */
ipcMain.handle("generated:regenerate", async (_event, id: string, files: string[]) => {
  const session = await selected(id);
  const results = files.map(file => {
    try { return { file, changed: regenerate(session.project.root, resolveProjectFile(session.project, file), beside(session)) }; }
    catch (error) { return { file, error: error instanceof Error ? error.message : String(error) }; }
  });
  if (results.some(result => result.changed)) { markPdfStale(session); await notify(session); }
  return results;
});
/** Writes new code from settings under plots/ or tables/ and returns its project path. */
ipcMain.handle("generated:create", async (_event, id: string, settings: GeneratorSettings) => {
  const session = await selected(id);
  const source = settings.kind === "table" ? settings.source : settings.series.find(series => series.type === "data" || series.type === "range")?.source;
  const name = saveGenerated(session.project.root, settings.kind, generatedCode(session.project.root, settings, beside(session)), source);
  await notify(session);
  return `${settings.kind === "plot" ? "plots" : "tables"}/${name}`;
});
/** Writes a generated file again from changed settings. */
ipcMain.handle("generated:rewrite", async (_event, id: string, file: string, settings: GeneratorSettings) => {
  const session = await selected(id);
  fs.writeFileSync(resolveProjectFile(session.project, file), generatedCode(session.project.root, settings, beside(session)), "utf8");
  markPdfStale(session);
  await notify(session);
});
/** Builds a table or plot preview with the report's class, options and preamble; cached in the report's working folder. */
ipcMain.handle("generated:preview", async (_event, id: string, kind: "plot" | "table", code: string, keys?: string) => {
  const { project } = await selected(id);
  const text = (file: string) => { const full = path.join(project.root, file); return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : ""; };
  return previewGenerated({ kind, code, keys, classFile: resourceFolder("framework", "labforge.cls"), mainTex: text("main.tex"), settings: text(".settings.tex"), fileIndex: usesLabForgeClass(project) ? writeFileIndex(project) : "",
    builder: readProjectSettings(project).builder, cacheDir: path.join(project.temporary, "previews") });
});

// =====================================================================================================================
// PDF AND BUILD IPC                                                                           @anchor desktop.build-ipc
// The report's PDF, SyncTeX lookups, the build and its cancellation, and the TeX check.
// =====================================================================================================================
ipcMain.handle("project:pdf", async (_event, id: string) => {
  const file = resolveProjectFile((await selected(id)).project, "main.pdf");
  return fs.existsSync(file) ? fs.readFileSync(file).toString("base64") : null;
});
// SyncTeX lookups between main.pdf and the report's files; both answer empty until a build has written the links.
// A report that built in a copy (synced folder) keeps its links in the copy, under the same relative paths.
const linksOf = (project: ProjectArchive) => syncTexFolder(project.root, project.temporary);
ipcMain.handle("project:source-at", async (_event, id: string, page: number, x: number, y: number) => sourceAt(linksOf((await selected(id)).project), page, x, y));
ipcMain.handle("project:pdf-at", async (_event, id: string, file: string, line: number) => pdfAt(linksOf((await selected(id)).project), file, line));
ipcMain.handle("project:build", async (_event, id: string) => {
  const session = await selected(id);
  if (session.building) throw new Error("This report is already building.");
  session.building = true; session.abort = new AbortController(); await notify(session);
  try {
    migrateProjectStyles(session.project, resourceFolder("templates", "report", "settings.tex"));
    addMissingClass(session.project, resourceFolder("framework"));
    refreshProjectClass(session.project, resourceFolder("framework"));
    const result = await buildProjectPdf(session.project, readProjectSettings(session.project).builder, undefined, session.abort.signal);
    session.pdfStale = result.stale;
    await notify(session);
    return result;
  } finally { session.building = false; session.abort = undefined; await notify(session); }
});
ipcMain.handle("app:check-tex", (_event, builder: ProjectBuilder) => checkTex(builder));
ipcMain.handle("app:open-link", async (_event, url: string) => { if (isTexDownload(url)) await shell.openExternal(url); });
/** Stops the running build of a report; the build then answers as cancelled. */
ipcMain.handle("project:cancel-build", (_event, id: string) => { const session = openSession(id); const running = !!session.abort; session.abort?.abort(); return running; });

// =====================================================================================================================
// SHELL IPC                                                                                   @anchor desktop.shell-ipc
// The main-process IPC every Forge app shares: export, the native menu and title, the title bar, updates, spelling,
// the clipboard and the command input source.
// =====================================================================================================================
/** Every file of the open reports, which an export may never overwrite. */
function projectSourceFiles(): string[] {
  const files: string[] = [];
  const visit = (folder: string) => {
    for (const item of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, item.name);
      if (item.isSymbolicLink()) continue;
      if (item.isDirectory()) visit(full); else if (item.isFile()) files.push(full);
    }
  };
  for (const session of sessions.values()) visit(session.project.root);
  return files;
}
const exportIpc = registerExportIpc(ipcMain, {
  formats: exportFormats,
  ignoreCase: process.platform !== "linux",
  protectedPaths: () => projectSourceFiles(),
  saveDialog: async (event, options) => {
    const owner = BrowserWindow.fromWebContents(event.sender as Electron.WebContents);
    const result = owner ? await dialogs.showSaveDialog(owner, options) : await dialogs.showSaveDialog(options);
    return result.canceled || !result.filePath ? null : result.filePath;
  },
  folderDialog: async (event, options) => {
    const owner = BrowserWindow.fromWebContents(event.sender as Electron.WebContents);
    const settings = { ...options, properties: ["openDirectory", "createDirectory"] as ("openDirectory" | "createDirectory")[] };
    const result = owner ? await dialogs.showOpenDialog(owner, settings) : await dialogs.showOpenDialog(settings);
    return result.canceled ? null : result.filePaths[0] ?? null;
  },
  readdir: folder => readdir(folder),
  writeFile: (file, bytes, flag) => writeFile(file, bytes, { flag }),
  resolve: file => path.resolve(file),
  dirname: file => path.dirname(file),
});
ipcMain.handle("app:copy-text", (_event, text: string) => { clipboard.writeText(text); });
ipcMain.handle("spell:legacy-words", () => addedWords());
ipcMain.on("app:command-input-source", (event, action: "begin" | "restore") => {
  if (window && event.sender === window.webContents && (action === "begin" || action === "restore")) commandInputSource(action);
});
ipcMain.on("app:command-input-context", (event, active: boolean) => {
  if (!window || event.sender !== window.webContents || typeof active !== "boolean") return;
  commandEditorActive = active;
  if (!active) commandInputSource("restore");
});
// Help › Check for updates… installs a release of the public repository named in forge.config.json.
if (forgeApp.identity.repository && app.isPackaged) registerUpdater(ipcMain, { repository: forgeApp.identity.repository, executable: process.execPath, platform: process.platform,
  quit: () => app.quit(), hasUnsavedWork: () => windowState.hasEdited(), openPath: file => shell.openPath(file) });
// The colours of the Windows window controls, and the native appearance (tooltips the system draws, context menus,
// file dialogs), follow the page's appearance.
registerTitleBarIpc(ipcMain, event => (event.sender === window?.webContents ? window : null), nativeTheme);
// The shell's IPC below keeps the window state; a cancelled prompt also lets the next close ask again.
ipcMain.on("closeCancelled", () => { closeRequested = false; });
// The main-process IPC every Forge app shares: the native menu from the page, the title, recent documents. LabForge has
// one window and saves its reports through its own project calls, so the shell's text-file writes are refused.
registerShellMainIpc(ipcMain, {
  windows: windowState,
  windowFor: event => (window && event.sender.id === window.webContents.id ? window : null),
  focusedWindow: () => ownerWindow(BrowserWindow.getFocusedWindow()),
  installMenu,
  newWindow: () => { window?.show(); window?.focus(); },
  canWriteFile: () => false,
  writeFile: () => Promise.reject(new Error("LabForge saves reports through its project files.")),
  addRecentDocument: file => app.addRecentDocument(file),
  systemLocale: () => app.getSystemLocale(),
});
// The shell's English and Greek spelling, in a utility process that loads the dictionaries on the first check.
registerSpelling(ipcMain, { fork: (modulePath, args, options) => utilityProcess.fork(modulePath, args, options), serviceName: `${forgeApp.identity.name} spelling`,
  ...spellingPaths({ packaged: app.isPackaged, resourcesPath: process.resourcesPath, desktopDir: __dirname }) });

// =====================================================================================================================
// RESULT                                                                                         @anchor desktop.result
// One LabForge runs at a time: a second launch hands its report to the first, and the first window opens once Electron
// is ready.
// =====================================================================================================================
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", (_event, argv) => {
    const file = argv.find(isReportArgument);
    if (file) window?.webContents.send("project:open-request", reportPath(file));
    window?.show(); window?.focus();
  });
  app.on("open-file", (event, file) => { event.preventDefault(); if (!window || window.webContents.isLoading()) pendingFile = file; else {
    window.webContents.send("project:open-request", reportPath(file));
  } });
  app.whenReady().then(() => {
    // Scratch folders of reports a LabForge that stopped without closing them left behind.
    sweepWorkingFolders();
    // The splash, the native menus and the first window start in the appearance kept in Settings › General, not the system's.
    nativeTheme.themeSource = storedAppearanceIn(folders.sharedSettings);
    splash = openSplash({ BrowserWindow, ipcMain, screen, dark: nativeTheme.shouldUseDarkColors } as unknown as SplashElectron, path.join(__dirname, ".."));
    const launched = process.argv.slice(1).find(isReportArgument);
    pendingFile ||= launched ? reportPath(launched) : null;
    if (pendingFile) splash.status(SPLASH_STEPS.opening(1));
    createWindow();
  });
  app.on("before-quit", () => windowState.beginQuit());
  app.on("will-quit", () => { commandInputSource("restore"); for (const session of sessions.values()) dispose(session); });
  app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
  app.on("activate", () => { if (!appWindows(BrowserWindow.getAllWindows()).length) createWindow(); });
}