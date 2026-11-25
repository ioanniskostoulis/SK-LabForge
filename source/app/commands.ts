// Licensed under the GNU General Public License v2 or later. See LICENSE.
import type { CommandSpec } from "forge-shell/app/command-spec";
import type { HelpCatalog, HelpDetails } from "forge-shell/app/command-help";
import { latexToggles } from "./editor-settings";
import { latexNames, latexTopics } from "./framework-commands";
import { createHelpCatalog, sharedCommands, sharedHelpGroups, type SharedCommand, type StandardAction } from "forge-shell/app/shared-commands";
import type { ForgeBlock } from "forge-shell/app/blocks";
import { forgeApp } from "./profile";
import { syntaxPattern } from "forge-shell/app/arguments";
import { itemCommand, type ItemCommand } from "forge-shell/app/item-command";
import type { ConsoleResult } from "forge-shell/app/terminal";
import { listingComment, type GeneratedListing } from "./generator-commands";

/**
 * What the `plot` and `table` verbs need from the app: the report's generated files, read before each command, and the
 * work only the app can do. main.ts fills it in; the shell's itemCommand makes the list and remove forms.
 */
export const generatorTerminal: {
  items: Record<"plot" | "table", GeneratedListing[]>;
  remove(item: GeneratedListing): Promise<string>;
  extra(kind: "plot" | "table", words: string[]): Promise<ConsoleResult>;
} = { items: { plot: [], table: [] }, remove: async () => "", extra: async () => ({ lines: [] }) };

const generatorItems = (kind: "plot" | "table", description: string, example: string, forms: [string, string][]): ItemCommand => itemCommand<GeneratedListing>({
  noun: kind, description, example,
  items: () => generatorTerminal.items[kind],
  name: item => item.name,
  detail: listingComment,
  remove: item => generatorTerminal.remove(item),
  extra: forms.map(([syntax, text]) => ({ syntax, description: text, run: words => generatorTerminal.extra(kind, words) })),
});
const plotCommand = generatorItems("plot", "List, add, open, regenerate or remove a plot, or set plot defaults", "plot add function 0.2*x^2 0:5", [
  ["plot add function <expression> [<range>]", "Add a plot of a function of x, from 0 to 10 unless given"],
  ["plot add points <point>...", "Add a plot of typed points"],
  ["plot add data <file> <range> [<sheet>...]", "Add a plot of a range of a data file, x in its first column"],
  ["plot open <item>", "Open a plot in its default app"],
  ["plot regenerate <item>", "Read a plot's data files again"],
  ["plot default [<key>] [<value>...]", "Show or set one plot default for this report"],
  ["plot defaults", "List the plot defaults of this report"],
]);
const tableCommand = generatorItems("table", "List, add, open, regenerate or remove a table, or change its format", "table add results.xlsx A1:D12", [
  ["table add <file> <range> [<sheet>...]", "Add a table from a range of a data file"],
  ["table open <item>", "Open a table in its default app"],
  ["table regenerate <item>", "Read a table's data file again"],
  ["table header <item> [on|off]", "Show or set whether the first row is the header"],
  ["table align <item> [<columns>...]", "Show or set column alignment and widths"],
  ["table smart <item> [on|off]", "Show or set whether formulas, units and symbols are written as TeX"],
]);
export const generatorCommands: Record<"plot" | "table", ItemCommand> = { plot: plotCommand, table: tableCommand };

/** LabForge's Terminal commands: syntax, descriptions and argument patterns. Help, usage errors and completion read this list. */
/** LabForge's own editor options are commands of their own (`mathpreview on`); the shell's are forms of `editor`. */
const lower = (text: string) => text[0].toLowerCase() + text.slice(1);
const optionCommands: readonly CommandSpec[] = latexToggles.map(item => ({ name: item.name, syntax: `${item.name} [on|off]`, description: `Show or set ${lower(item.label)}`, args: syntaxPattern([`${item.name} [on|off]`]), choices: ["on", "off"], example: `${item.name} on` }));

/** The shell's blocks LabForge declares in forge.config.json. */
export const BLOCKS: readonly ForgeBlock[] = forgeApp.blocks;
/** The standard actions LabForge has; the shell's shared commands run them as their menu items do. LabForge has no Fit
 * (Actual size is the editor's text size). */
export const ACTIONS: readonly StandardAction[] = ["file.new", "file.open", "file.save", "file.saveAs", "file.close", "edit.undo", "edit.redo",
  "view.zoomIn", "view.zoomOut", "view.actualSize", "app.settings", "about", "about.whatsNew", "about.shortcuts", "about.licenses"];
/** The bottom panes, Terminal first and Messages last. */
export const PANES = ["terminal", "plots", "tables", "messages"] as const;
/** The shell's shared commands for these actions, LabForge's blocks and the editor environment (goto, find, replace). */
export const shared: readonly SharedCommand[] = sharedCommands(ACTIONS, { blocks: BLOCKS, environment: forgeApp.environment });
const sharedSpecs: readonly CommandSpec[] = shared.map(({ spec }) => spec.name === "panel"
  ? { ...spec, choices: ["on", "off", ...PANES], example: "panel messages" } : spec);

/** LabForge's own commands, after the shared ones. */
const own: readonly CommandSpec[] = [
  { name: "health", syntax: "health [reminder [off|2|3|4|5|6]]", description: "Show or set active-use break reminders", args: syntaxPattern(["health [reminder [off|2|3|4|5|6]]"]), choices: ["reminder"], example: "health reminder off",
    subcommands: [{ syntax: "health", description: "Show the active-use reminder setting" }, { syntax: "health reminder [off|2|3|4|5|6]", description: "Set the active-use break reminder" }] },
  { name: "tabs", syntax: "tabs", description: "List the open reports", args: syntaxPattern(["tabs"]) },
  { name: "tab", syntax: "tab <number>", description: "Switch to an open report", args: syntaxPattern(["tab <number>"]), example: "tab 2" },
  ...optionCommands,
  { name: "hidden", syntax: "hidden [on|off]", description: "Show or set whether hidden files are listed", args: syntaxPattern(["hidden [on|off]"]), choices: ["on", "off"], example: "hidden on" },
  { name: "files", syntax: "files", description: "List files or show hidden ones in the inspector", example: "files hidden on",
    args: syntaxPattern(["files", "files hidden [on|off]"]),
    subcommands: [
      { syntax: "files", description: "List the report's files" },
      { syntax: "files hidden [on|off]", description: "Show or set whether hidden files are listed" },
    ] },
  { name: "pdf", syntax: "pdf [follow [on|off]]", description: "Show the PDF preview, or set whether it follows the cursor", args: syntaxPattern(["pdf [follow [on|off]]"]), example: "pdf follow on",
    subcommands: [{ syntax: "pdf", description: "Show the PDF preview" }, { syntax: "pdf follow [on|off]", description: "Show or set whether the PDF keeps the cursor's line in view" }] },
  { name: "preset", syntax: "preset [<name>]", description: "Show or select the report style", args: syntaxPattern(["preset [<name>]"]),
    example: "preset thesis" },
  { name: "language", syntax: "language [greek|english]", description: "Show or set the document language", args: syntaxPattern(["language [greek|english]"]),
    choices: ["greek", "english"], example: "language english" },
  { name: "latex", syntax: "latex [<command>|<topic>]", description: "List LaTeX commands or show one command's entry", example: "latex textwidth",
    args: syntaxPattern(["latex [<command>|<topic>]", "latex new <name> <arguments> <body>..."]),
    subcommands: [
      { syntax: "latex", description: "List LabForge's report commands" },
      { syntax: "latex <topic>", description: "List a topic's commands or the report's custom commands" },
      { syntax: "latex packages", description: "List packages included by LabForge and declared by this report" },
      { syntax: "latex <command>", description: "Show one command's entry" },
      { syntax: "latex new <name> <arguments> <body>", description: "Define a command of your own for this report" },
    ] },
  { name: "bibliography", syntax: "bibliography [on|off]", description: "Show or set whether the report has a bibliography", args: syntaxPattern(["bibliography [on|off]"]),
    choices: ["on", "off"], example: "bibliography on" },
  { name: "plots", syntax: "plots", description: "List the report's plots and whether their data changed", args: syntaxPattern(["plots"]) },
  { name: "tables", syntax: "tables", description: "List the report's tables and whether their data changed", args: syntaxPattern(["tables"]) },
  plotCommand.spec,
  tableCommand.spec,
  { name: "build", syntax: "build [save [on|off]]", description: "Build the report PDF, or set whether Save also builds it", args: syntaxPattern(["build [save [on|off]]"]), example: "build save on",
    subcommands: [{ syntax: "build", description: "Build the report PDF with the selected builder" }, { syntax: "build save [on|off]", description: "Show or set whether Save also builds the PDF" }] },
  { name: "label", syntax: "label rename <old> <new>", description: "Rename a label and every reference to it", args: syntaxPattern(["label rename <old> <new>"]), example: "label rename fig:a fig:setup" },
  { name: "cancel", syntax: "cancel", description: "Cancel the running build", args: syntaxPattern(["cancel"]) },
  { name: "finder", syntax: "finder [<file>|all]", description: "Show the report, a file or all open files in Finder", args: syntaxPattern(["finder [<file>...|all]"]), example: "finder references.bib" },
  { name: "status", syntax: "status", description: "Show the report's name, file count and unsaved state", args: syntaxPattern(["status"]) },
];


const details: Record<string, HelpDetails> = {
  health: { notes: ["Active-use history stays on this device.", "The reminder is shown after the selected number of active hours in a day."] },
  finder: { notes: ["With no value, the report folder is shown; all shows every open file."] },
  files: { notes: ["Listing files needs an open report; the hidden form works at any time."] },
  latex: { notes: ["Names work with or without the backslash.", "Hovering a command in the editor shows the same entry.", "A new command is written to the preamble of main.tex and then completes like the others."] },
  tabs: { notes: ["The numbers are positions; they shift when a report opens or closes."] },
  tab: { notes: ["The number is the position shown by tabs."] },
  build: { notes: ["Press Ctrl+C to cancel the build while it runs."] },
  cancel: { notes: ["The last good PDF stays in the preview."] },
  bibliography: { notes: ["On reads references.bib and runs the bibliography tool; write \\mybibliography where the list belongs."] },
  preset: { notes: ["Names come from the active report's .settings.tex.", "Edits the class line of main.tex; undo reverts it."] },
  language: { notes: ["Edits the class line of main.tex; undo reverts it."] },
  plots: { notes: ["Plots are the .tex files in plots/. Out of date means a data file changed since the plot was written."] },
  tables: { notes: ["Tables are the .tex files in tables/. Out of date means its data file changed since the table was written."] },
  plot: { ...plotCommand.details, notes: [...(plotCommand.details.notes ?? []), "regenerate also takes all.", "A <point> is x,y, such as 1,2.5.", "A <range> has x in its first column and a series in each further column; a header row names them.", "Spreadsheets are read from the folder of the report file; write a name, or a path from that folder.", "Regenerate replaces only the data lines, so your other edits stay.", "Defaults are written to the preamble of main.tex as \\labforgesetup{plot-<key> = <value>}."] },
  table: { ...tableCommand.details, notes: [...(tableCommand.details.notes ?? []), "regenerate also takes all.", "Spreadsheets are read from the folder of the report file; write a name, or a path from that folder.", "Alignment is a letter per column, such as lcr, each with an optional width as in l c[2] r; auto follows the data file.", "Regenerate replaces only the rows; header, align and smart write the table again from its settings."] },
};

// The shared commands' help comes only from the shell, so that it reads the same as in every Forge app; LabForge's own entries follow.
const catalog = createHelpCatalog({
  shared: shared.map(entry => ({ ...entry, spec: sharedSpecs.find(spec => spec.name === entry.spec.name)! })),
  commands: own,
  details,
  // Commands and forms that work with no report open. `files` and `panel` also have forms that need one.
  onWelcome: [...optionCommands.map(command => command.name), "health", "hidden", "files", "tabs"],
  alwaysChoices: ["inspector", "panel", "theme", "preset", "language", "bibliography", "hidden", ...optionCommands.map(command => command.name)],
  noDocumentMessage: "Open a report project first.",
});
/** LabForge's help: the shell's catalogue, with LabForge's commands placed in the shared groups in menu order. */
export const helpCatalog: HelpCatalog = { ...catalog, groups: helpGroups() };
export const commands: readonly CommandSpec[] = helpCatalog.commands;
export const availableOnWelcome: ReadonlySet<string> = helpCatalog.availableOnWelcome;

/** The shared groups with LabForge's commands added, in menu order: File, Edit, View, Editor, Document, Help, then
 * Plots and tables (bottom panes, not a menu) and Console last. */
function helpGroups(): [string, string[]][] {
  const groups = new Map(sharedHelpGroups(shared));
  const add = (group: string, names: string[]) => groups.set(group, [...(groups.get(group) ?? []), ...names]);
  add("File", ["tabs", "tab", "finder"]);
  add("View", ["files", "hidden", "pdf"]);
  add("View", ["health"]);
  const order: [string, string[]][] = [["File", []], ["Edit", []], ["View", []], ["Editor", optionCommands.map(command => command.name)],
    ["Document", ["preset", "language", "bibliography", "latex", "label", "build", "cancel", "status"]], ["Help", []], ["Plots and tables", ["plots", "tables", "plot", "table"]], ["Console", []]];
  return order.map(([group, names]) => [group, [...(groups.get(group) ?? []), ...names]] as [string, string[]]).filter(([, names]) => names.length);
}

export const findCommand = (name: string): CommandSpec | undefined => commands.find(command => command.name === name);

/** Words that may follow `verb` as its first argument, for Tab completion. */
export function firstArguments(verb: string, welcome: boolean): string[] {
  if (verb === "help") return commands.filter(command => !welcome || availableOnWelcome.has(command.name)).map(command => command.name);
  if (verb === "files") return ["hidden"];
  if (verb === "history") return ["clear", "limit"];
  if (verb === "latex") return [...latexTopics, "new", ...latexNames()];
  if (verb === "plot") return ["list", "add", "open", "regenerate", "remove", "default", "defaults"];
  if (verb === "table") return ["list", "add", "open", "regenerate", "remove", "header", "align", "smart"];
  if (verb === "health") return ["reminder"];
  if (verb === "panel" && welcome) return ["on", "off", "terminal"];
  return findCommand(verb)?.choices ?? [];
}
