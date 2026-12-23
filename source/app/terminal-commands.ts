// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The Terminal commands the frame leaves to LabForge: goto, find and replace in the focused file, the shell's `editor`
// preferences, and LabForge's own (commands.ts): build and PDF, files, tabs, class options, plots and tables. main.ts
// gives the frame's state through a TerminalHost, so this module never imports main.ts.

import type { ForgeApp } from "forge-shell/app/create-app";
import type { ConsoleResult } from "forge-shell/app/terminal";
import { runSharedCommand } from "forge-shell/app/shared-commands";
import { editorTarget } from "forge-shell/app/editor-target";
import { editorPreferenceCommand } from "forge-shell/app/editor-preferences";
import { healthCommand } from "forge-shell/app/health";
import { readClassOptions, type ClassOptions } from "./document-class";
import { latexHelp, setReportPackageSource } from "./framework-commands";
import { showWritingHelper } from "./about";
import { countLabel, countRows, insightsScope, type Insights } from "./insights";
import { latexOptionCommand, latexToggles, type EditorSettings, type LatexEditorOptions } from "./editor-settings";
import type { LatexEditor } from "./latex-editor";
import type { SupportingViews } from "./supporting-views";
import type { FilesSettings } from "./file-browser";
import { tableColumns, type GeneratorSettings } from "../engine/generators";
import { includeLine } from "./generator-form";
import { smartOn } from "../engine/smart-formatting";
import { findGenerated, listingComment, plotDefaults, plotFromArguments, readPlotDefaults, setPlotDefault, tableFromArguments } from "./generator-commands";
import { ACTIONS, APP_COMMANDS, PROFILE, catalog, generatorCommands, generatorTerminal } from "./commands";
import type { Api, ProjectView, Snapshot } from "./report-api";

declare const __FORGE_VERSION__: string;

// =====================================================================================================================
// GIVEN VALUES                                                                         @anchor terminal-commands.given
// =====================================================================================================================
/** LabForge's own commands by name, as defined in commands.ts. */
const OWN_COMMANDS = new Map(APP_COMMANDS.map(command => [command.definition.name, command.definition]));
const NO_CLASS_LINE = "main.tex has no \\documentclass{.labforge} line.";

/** The preferences the Terminal shows and sets: LabForge's own, apart from the frame's. */
export interface TerminalPrefs { editor: LatexEditorOptions; files: FilesSettings; pdfFollow: boolean; buildOnSave: boolean }

/** What the Terminal commands read and call in the frame: main.ts's shared state, given as functions. */
export interface TerminalHost {
  api: Api;
  editorPreferences: Parameters<typeof editorPreferenceCommand>[1];
  health: Parameters<typeof healthCommand>[1];
  active(): ProjectView | null;
  projects(): readonly ProjectView[];
  app(): ForgeApp<ProjectView> | undefined;
  editor(): LatexEditor;
  supportingViews(): SupportingViews;
  prefs(): TerminalPrefs;
  updatePrefs(patch: Partial<Pick<TerminalPrefs, "pdfFollow" | "buildOnSave">>): void;
  /** The PDF follows the cursor again from where it is now. */
  restartFollow(): void;
  setEditorSettings(patch: Partial<EditorSettings>): void;
  setFilesSettings(patch: Partial<FilesSettings>): void;
  setClassOptions(patch: Partial<ClassOptions>): boolean;
  runAction(id: string): void;
  bringToFront(project: ProjectView): Promise<void>;
  renderTree(): void;
  loadPdf(): Promise<void>;
  buildPdf(signal?: AbortSignal): Promise<string>;
  cancelBuild(): Promise<string>;
  revealFiles(paths: string[]): void;
  readInsights(project: ProjectView): Promise<Insights>;
  saveText(project: ProjectView): Promise<boolean>;
  updateSnapshot(value: Snapshot): ProjectView;
  addCustomCommand(name: string, args: string, body: string, description: string): Promise<string | null>;
  problemText(error: unknown): string;
}

// =====================================================================================================================
// METHOD                                                                               @anchor terminal-commands.method
// =====================================================================================================================
/** One Terminal line per regenerated file: regenerated, already current, or why it was not. */
function regenerateLines(results: { file: string; changed?: boolean; error?: string }[], problemText: (error: unknown) => string): string[] {
  return results.map(result => result.error ? `${result.file} was not regenerated: ${problemText(result.error)}` : result.changed ? `${result.file} regenerated.` : `${result.file} is already current.`);
}

// =====================================================================================================================
// RESULT                                                                               @anchor terminal-commands.result
// =====================================================================================================================
/** The Terminal commands wired to the frame; also gives the shell's plot and table commands their remove and extra steps. */
export function terminalCommands(host: TerminalHost) {
  const { api } = host;

  /** `plots`, `tables`, `plot …` and `table …`: listings, new plots and tables, regenerate, removal, plot defaults and table format. */
  async function generatorCommand(verb: "plots" | "tables" | "plot" | "table", args: string[]): Promise<ConsoleResult> {
    const project = host.active()!;
    const editor = host.editor();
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
      if (next === null) return { lines: [`${NO_CLASS_LINE} Add one to set plot defaults.`] };
      // The default is written into the preamble of main.tex as one undoable edit, and saved so the previews read it.
      editor.applyText(next);
      await host.saveText(project);
      return { lines: [`plot-${spec.key} set to ${value} in the preamble of main.tex.`] };
    }
    if (action === "regenerate" && target === "all") {
      const files = items.filter(item => item.settings).map(item => item.file);
      if (!files.length) return { lines: [`No ${folder} to regenerate: none has LabForge settings.`] };
      return { lines: regenerateLines(await api.regenerate(project.id, files), host.problemText) };
    }
    const item = findGenerated(items, target ?? "");
    if (!item) return { lines: [`No ${kind} ${target}. Type ${folder} to list them.`] };
    if (action === "open") { await api.external(project.id, item.file); return { lines: [`Opened ${item.file}.`] }; }
    if (action === "regenerate") return { lines: regenerateLines(await api.regenerate(project.id, [item.file]), host.problemText) };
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

  /** `preset`, `language` and `bibliography` show or set an option of the class line of main.tex. */
  function classCommand(verb: "preset" | "language" | "bibliography", arg: string): ConsoleResult {
    const options = readClassOptions(host.editor().text);
    if (!options) return { lines: [`${NO_CLASS_LINE} Add one to use this command.`] };
    const name = verb[0].toUpperCase() + verb.slice(1);
    const current = verb === "bibliography" ? (options.bibliography ? "on" : "off") : options[verb];
    if (!arg) return { lines: [`${name} is ${current}.`] };
    if (verb === "preset" && !host.active()?.presets.includes(arg)) return { lines: [`Preset ${arg} is not defined in .settings.tex. Add a \\labforgepreset{${arg}}{...} block there first.`] };
    if (arg === current) return { lines: [`${name} is already ${arg}.`] };
    host.setClassOptions(verb === "bibliography" ? { bibliography: arg === "on" } : { [verb]: arg });
    return { lines: [`${name} set to ${arg}.`] };
  }

  generatorTerminal.remove = async item => {
    const project = host.active()!;
    if (api.preview) return `Plots and tables need the LabForge desktop app.`;
    const file = item.file;
    host.updateSnapshot(await api.trash(project.id, file));
    return `Moved ${file} to the ${api.platform === "win32" ? "Recycle Bin" : "Trash"}.`;
  };
  generatorTerminal.extra = async (kind, words) => {
    try { return await generatorCommand(kind, words); }
    catch (error) { return { lines: [host.problemText(error)] }; }
  };

  return {
    /**
     * The Terminal commands the frame leaves to LabForge, after their arguments were checked: goto, find and replace in the
     * focused file, the shell's `editor` preferences, and LabForge's own. Null leaves a command to the shell.
     */
    async appCommand(verb: string, arg: string, signal?: AbortSignal): Promise<ConsoleResult | null> {
      const args = arg ? arg.split(/\s+/) : [];
      const prefs = host.prefs();
      if (verb === "goto" || verb === "find" || verb === "replace") {
        // goto, find and replace work in the focused supporting file, or else in main.tex.
        return runSharedCommand(verb, arg, {
          run: action => { host.runAction(action); }, actions: ACTIONS, hasDocument: !!host.active(), noun: PROFILE.document.noun,
          productName: PROFILE.identity.name, version: __FORGE_VERSION__,
          editor: () => host.active() ? editorTarget(host.supportingViews().focused()?.view ?? host.editor().view) : null,
        });
      }
      if (verb === "editor") return editorPreferenceCommand(arg ? `editor ${arg}` : "editor", host.editorPreferences);
      const own = OWN_COMMANDS.get(verb);
      if (!own) return null;
      if (own.document && !host.active()) return { lines: [catalog.noDocumentMessage] };
      if (verb === "health") return healthCommand(arg, host.health);
      if (latexToggles.some(item => item.name === verb)) {
        const result = latexOptionCommand(verb, args, prefs.editor);
        if (!result) return null;
        if (result.patch?.commandLanguage && (api.preview || !["darwin", "win32"].includes(api.platform))) return { lines: ["English input for LaTeX commands needs the LabForge desktop app on macOS or Windows."] };
        if (result.patch) host.setEditorSettings(result.patch);
        return { lines: result.lines };
      }
      if ((verb === "files" && args[0] === "hidden") || verb === "hidden") {
        if (verb === "files") args.shift();
        if (!args.length) return { lines: [`Hidden files are ${prefs.files.showHidden ? "shown" : "hidden"}.`] };
        const show = args[0] === "on";
        if (prefs.files.showHidden === show) return { lines: [`Hidden files are already ${show ? "shown" : "hidden"}.`] };
        host.setFilesSettings({ showHidden: show }); return { lines: [show ? "Hidden files shown." : "Hidden files hidden."] };
      }
      if (verb === "tabs") {
        const open = host.projects(), current = host.active();
        return { lines: open.length ? open.map((project, index) => ({ type: "numbered" as const, number: index + 1, label: project.name, comment: [project === current ? "active" : "", project.dirty ? "unsaved" : ""].filter(Boolean).join(", ") })) : [`No ${PROFILE.document.tabs.noun} tabs open.`] };
      }
      if (verb === "helper") { const app = host.app(); if (app) showWritingHelper(app.info); return { lines: ["Showing the writing helper."] }; }
      const active = host.active();
      if (!active) return { lines: [catalog.noDocumentMessage] };
      if (verb === "latex" && args[0] === "new") {
        const added = await host.addCustomCommand(args[1], args[2], args.slice(3).join(" "), "");
        return { lines: [added ?? `Added \\${args[1]} to the preamble of main.tex.`] };
      }
      if (verb === "latex") {
        if (arg === "packages") setReportPackageSource(active.text);
        const lines = latexHelp(arg);
        return { lines: lines ?? [`Unknown report command: ${arg}. Type latex to list them.`] };
      }
      if (verb === "tab") {
        const target = host.projects()[Number(arg) - 1];
        if (!target) return { lines: [`There is no report ${arg}. Type tabs to list them.`] };
        await host.bringToFront(target);
        return { lines: [`Switched to ${target.name}.`] };
      }
      if (verb === "pdf" && args[0] === "follow") {
        if (args[1]) { host.updatePrefs({ pdfFollow: args[1] === "on" }); host.restartFollow(); }
        return { lines: [`PDF follows cursor is ${host.prefs().pdfFollow ? "on" : "off"}.`] };
      }
      if (verb === "pdf") { active.pdfOpen = true; host.renderTree(); await host.loadPdf(); return { lines: ["Showing PDF preview."] }; }
      if (verb === "build" && args[0] === "save") {
        if (args[1]) host.updatePrefs({ buildOnSave: args[1] === "on" });
        return { lines: [`Build on save is ${host.prefs().buildOnSave ? "on" : "off"}.`] };
      }
      if (verb === "build") {
        if (api.preview) return { lines: ["Building needs the LabForge desktop app."] };
        return { lines: [await host.buildPdf(signal)] };
      }
      if (verb === "cancel") {
        if (api.preview) return { lines: ["Building needs the LabForge desktop app."] };
        return { lines: [await host.cancelBuild()] };
      }
      if (verb === "finder") {
        const manager = api.platform === "win32" ? "File Explorer" : "Finder";
        if (api.preview) return { lines: [`Showing files in ${manager} needs the LabForge desktop app.`] };
        if (!arg) { await api.contents(active.id); return { lines: [`Showing the report in ${manager}.`] }; }
        const open = ["main.tex", ...host.supportingViews().files(active.id).map(file => file.path)];
        const paths = arg.toLowerCase() === "all" ? open : [arg];
        const missing = paths.find(path => !active.files.some(file => file.path === path && file.kind !== "folder"));
        if (missing) return { lines: [`There is no file ${missing}. Type files to list them.`] };
        host.revealFiles(paths);
        return { lines: [`Showing ${paths.length === 1 ? paths[0] : `${paths.length} files`} in ${manager}.`] };
      }
      if (verb === "files") {
        const visible = active.files.filter(file => file.kind !== "folder" && (prefs.files.showHidden || !file.hidden));
        return { lines: visible.length ? visible.map((file, index) => ({ type: "numbered" as const, number: index + 1, label: file.path, comment: file.kind })) : ["No files."] };
      }
      if (verb === "preset" || verb === "language" || verb === "bibliography") return classCommand(verb, arg);
      if (verb === "plots" || verb === "tables") {
        try { return await generatorCommand(verb, args); }
        catch (error) { return { lines: [host.problemText(error)] }; }
      }
      if (verb === "plot" || verb === "table") {
        // The shell's itemCommand makes list and remove; the report's files are read first, since its items are synchronous.
        try { generatorTerminal.items[verb] = await api.generated(active.id, verb); }
        catch (error) { return { lines: [host.problemText(error)] }; }
        return generatorCommands[verb].run(arg);
      }
      if (verb === "insights") {
        const insights = await host.readInsights(active);
        return { lines: [...countRows.map(([label, key]) => ({ type: "entry" as const, label,
          comment: [`${countLabel(insights.text[key])} in the text`, ...(insights.selection ? [`${countLabel(insights.selection[key])} selected`] : []), `${countLabel(insights.source[key])} in the source`].join(", ") })),
          { type: "note" as const, text: insightsScope(insights) }] };
      }
      if (verb === "status") {
        const count = active.files.filter(file => file.kind !== "folder" && !file.hidden).length;
        return { lines: [`${active.name}: ${count} ${count === 1 ? "file" : "files"}${active.dirty ? ", unsaved changes" : ""}.`] };
      }
      return null;
    },
  };
}
