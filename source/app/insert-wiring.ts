// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The toolbar's report commands: the insert families and the tool search, Figures from the report's files, Custom
// commands from the preamble of main.tex, and the citation keys `\cite{` offers. main.ts gives the frame's state through
// an InsertHost, so this module never imports main.ts.

import type { ForgeApp } from "forge-shell/app/create-app";
import type { MessageKind } from "forge-shell/app/messages";
import { setTip, tipOf } from "forge-shell/app/tips";
import { readClassOptions } from "./document-class";
import { customTools, figureTools, insertFamilies, noCustomTool, type InsertTool } from "./insert-tools";
import { commandDefinition, commandProblem, parseCustomCommands } from "./tex-commands";
import { addToPreamble } from "../engine/preamble";
import { findFrameworkCommand, getCustomCommands, setCustomCommands, setReportPackageSource } from "./framework-commands";
import { setCitationSource, type LatexEditor } from "./latex-editor";
import type { SupportingViews } from "./supporting-views";
import { catalog } from "./commands";
import type { ProjectView } from "./report-api";

// =====================================================================================================================
// GIVEN VALUES                                                                             @anchor insert-wiring.given
// =====================================================================================================================
/** How long the text of main.tex rests before its custom commands are read again. */
const CUSTOM_READ_DELAY_MS = 180;
/** Where a report keeps its bibliography: references.bib, or data/references.bib in older reports. */
const BIBLIOGRAPHY_PATHS = ["references.bib", "data/references.bib"];
const PLAIN_TIP = "Needs the LabForge class: \\documentclass{.labforge} in main.tex.";
const NO_CUSTOM_TIP = "No custom commands yet. Define one with \\newcommand in the preamble of main.tex.";

/** What the insert tools read and call in the frame: main.ts's shared state, given as functions. */
export interface InsertHost {
  active(): ProjectView | null;
  app(): ForgeApp<ProjectView> | undefined;
  editor(): LatexEditor;
  supportingViews(): SupportingViews;
  toolstrip(): HTMLElement;
  read(id: string, path: string): Promise<string>;
  saveText(project: ProjectView): Promise<boolean>;
  report(text: string, kind: MessageKind, project: ProjectView): void;
}

// =====================================================================================================================
// METHOD                                                                                   @anchor insert-wiring.method
// =====================================================================================================================
/** The report's .bib file: references.bib, or data/references.bib in older reports. */
export function bibliographyPath(project: ProjectView): string | undefined {
  return BIBLIOGRAPHY_PATHS.find(path => project.files.some(file => file.path === path));
}
/** A report whose main.tex has no LabForge class line: plain LaTeX, where LabForge's own commands cannot work. */
export const isPlain = (project: ProjectView | null): boolean => !!project && !readClassOptions(project.text);
/** A report command as a flyout tool: it writes once at the cursor (an action, never in use). */
export const flyoutTool = (item: InsertTool) => ({ id: item.id, icon: item.icon, label: item.label, iconWidth: null, shortcut: null, disabled: false, use: "action" as const, active: false });
/** The Custom commands family; setInsertEnabled greys it out while the report has none. */
export const customFlyout = (tools: readonly InsertTool[]) => (tools.length ? tools : [noCustomTool]).map(flyoutTool);
const standardSnippet = (name: string): string | undefined => findFrameworkCommand(name)?.snippet;

// =====================================================================================================================
// RESULT                                                                                   @anchor insert-wiring.result
// =====================================================================================================================
/** The insert tools wired to the frame: what main.ts calls when the report, its files or its text change. */
export function insertWiring(host: InsertHost) {
  let insertSearch: HTMLInputElement | undefined;
  let insertTools = new Map<string, InsertTool>();
  let figuresShown = "";
  /** The commands the report defines in main.tex, offered by completion, hover, Terminal and the toolbar's Custom commands menu. */
  let customShown = "";
  let citationsShown = "";
  let customMainTimer: number | undefined;
  /** The tips the insert families had before a plain file took them. */
  const familyTips = new Map<string, string>();

  /** Gives `\cite{` the keys of the report's .bib file; an open .bib view is read as typed, a closed one when its size changes. */
  function refreshCitations(): void {
    const project = host.active(), path = project && bibliographyPath(project);
    if (!project || !path) { citationsShown = ""; setCitationSource(null); return; }
    const open = host.supportingViews().find(project.id, path);
    if (open) { citationsShown = ""; setCitationSource(open.view.state.doc.toString()); return; }
    const signature = `${project.id}:${path}:${project.files.find(file => file.path === path)!.size}`;
    if (signature === citationsShown) return;
    citationsShown = signature;
    void host.read(project.id, path).then(text => { if (host.active() === project) setCitationSource(text); }).catch(() => { citationsShown = ""; setCitationSource(null); });
  }
  /** The tools of every family, for insertById; Figures follows the report's files and Custom commands its preamble. */
  function buildInsertFamilies(): void {
    const files = host.active()?.files ?? [];
    figuresShown = figureTools(files).map(item => item.id).join("\n");
    insertTools = new Map();
    for (const family of insertFamilies) {
      const tools = family.id === "insert-figures" ? figureTools(files) : family.tools;
      for (const item of tools) insertTools.set(item.id, item);
      if (family.id === "insert-figures") host.app()?.toolbar.setFamilyTools(family.id, tools.map(flyoutTool));
    }
    const custom = customTools(getCustomCommands());
    for (const item of custom) insertTools.set(item.id, item);
    host.app()?.toolbar.setFamilyTools("insert-custom", customFlyout(custom));
  }
  /** The insert families need an open report that uses the LabForge class; over a plain file their tip says so. The search works in both. */
  function setInsertEnabled(open: boolean): void {
    const plain = open && isPlain(host.active());
    for (const id of [...insertFamilies.map(family => family.id), "insert-custom"]) {
      const empty = open && id === "insert-custom" && !getCustomCommands().length;
      host.app()?.toolbar.setEnabled(id, open && !plain && !empty);
      const button = host.toolstrip().querySelector<HTMLElement>(`[data-tool="${id}"]`);
      if (!button) continue;
      if (plain || empty) {
        if (!familyTips.has(id)) familyTips.set(id, tipOf(button) ?? "");
        setTip(button, plain ? PLAIN_TIP : NO_CUSTOM_TIP);
      } else if (familyTips.has(id)) { setTip(button, familyTips.get(id)!); familyTips.delete(id); }
    }
    if (insertSearch) insertSearch.disabled = !open;
  }
  function rebuildCustomCommands(force = false): void {
    const project = host.active();
    setReportPackageSource(project?.text ?? "\\documentclass{.labforge}");
    const commands = project ? parseCustomCommands(project.text) : [];
    const signature = `${isPlain(project) ? "plain" : ""}|${commands.map(command => `${command.name}:${command.snippet}`).join("|")}`;
    setCustomCommands(commands);
    if (!force && signature === customShown) return;
    customShown = signature;
    buildInsertFamilies(); setInsertEnabled(!!project);
  }

  return {
    refreshCitations, buildInsertFamilies, setInsertEnabled, rebuildCustomCommands,
    /** The tool search's field, disabled with the insert tools while no report is open. */
    setup(): void {
      insertSearch = host.toolstrip().querySelector<HTMLInputElement>("#toolstrip-search input") ?? undefined;
      buildInsertFamilies();
      setInsertEnabled(false);
    },
    /** Draw Figures again when the active report's figure files changed. */
    refreshFigures(): void {
      if (figureTools(host.active()?.files ?? []).map(item => item.id).join("\n") !== figuresShown) { buildInsertFamilies(); setInsertEnabled(true); }
    },
    /** Read the commands main.tex defines a moment after the text stops changing. */
    scheduleCustomMain(): void {
      if (customMainTimer) clearTimeout(customMainTimer);
      customMainTimer = window.setTimeout(() => rebuildCustomCommands(), CUSTOM_READ_DELAY_MS);
    },
    /** Write a new command at the end of the preamble of main.tex, as one undoable edit. Returns the reason it cannot, or null. */
    async addCustomCommand(name: string, args: string, body: string, description: string): Promise<string | null> {
      const project = host.active();
      if (!project) return catalog.noDocumentMessage;
      const problem = commandProblem(name, args, body, word => !!findFrameworkCommand(word));
      if (problem) return problem;
      const editor = host.editor();
      const added = addToPreamble(editor.text, commandDefinition(name, Number(args), body, description));
      if (!added) return "main.tex has no \\documentclass{.labforge} line. Add one to define commands.";
      editor.applyText(added.text, added.at);
      rebuildCustomCommands();
      await host.saveText(project);
      host.report(`Added \\${name} to the preamble of main.tex.`, "info", project);
      return null;
    },
    /** True for an id a toolbar tool or the search writes (insertById). */
    isInsert: (id: string): boolean => insertTools.has(id) || id.startsWith("custom:") || id.startsWith("std:"),
    /** Write a report command at the cursor. */
    insertById(id: string): void {
      if (!host.active()) return;
      const standard = id.startsWith("std:") ? standardSnippet(id.slice(4)) : undefined;
      const snippet = standard ?? insertTools.get(id)?.snippet;
      if (snippet) host.editor().insertCommand(snippet);
    },
  };
}
