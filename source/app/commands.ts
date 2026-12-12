// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The blocks and Terminal commands of LabForge, apart from the page, so tests/app/conformance.ts checks them against
// the shell without a window: the shared commands of the declared blocks and the editor environment, then LabForge's own.
import config from "../../forge.config.json";
import { profileBlocks, type ForgeBlock } from "forge-shell/app/blocks";
import type { HelpCatalog } from "forge-shell/app/command-help";
import { defineCommand, type CommandDefinition, type CommandOptionDefinition, type DefinedCommand } from "forge-shell/app/command-definition";
import { itemCommand, type ItemCommand } from "forge-shell/app/item-command";
import type { ForgeEnvironment } from "forge-shell/app/profile";
import { createHelpCatalog, sharedCommands, type StandardAction } from "forge-shell/app/shared-commands";
import { workspaceCommands } from "forge-shell/app/workspace-commands";
import { HEALTH_COMMAND } from "forge-shell/app/health";
import type { ConsoleResult } from "forge-shell/app/terminal";
import { latexToggles } from "./editor-settings";
import { listingComment, type GeneratedListing } from "./generator-commands";

// The shared mechanisms LabForge declares in forge.config.json: documents, export, generators and updates.
export const ENVIRONMENT = config.environment as ForgeEnvironment;
export const BLOCKS = profileBlocks({ ...config, environment: ENVIRONMENT, blocks: config.blocks as ForgeBlock[] });
/** The profile with its checked blocks, as the shell's functions take it. */
export const PROFILE = { ...config, environment: ENVIRONMENT, blocks: BLOCKS };

/** The standard actions LabForge has; the shared commands of the declared blocks follow from them. LabForge has no Fit
 * (Actual size is the editor's text size). */
export const ACTIONS: StandardAction[] = [
  "file.new", "file.open", "file.save", "file.saveAs", "file.close", "file.export", "edit.undo", "edit.redo",
  "edit.joinLines", "edit.sortLines", "edit.trimTrailingWhitespace", "view.zoomIn", "view.zoomOut", "view.actualSize", "app.settings", "about", "about.whatsNew", "about.shortcuts", "about.licenses",
];
/** An editor has no items: the plot and table commands are LabForge's own, below. */
export const ITEMS: ItemCommand[] = [];
export const SHARED = sharedCommands(ACTIONS, { blocks: BLOCKS, environment: ENVIRONMENT, items: ITEMS });
export const WORKSPACE = workspaceCommands(ITEMS);
/** The bottom panes, Terminal first and Messages last. */
export const PANES = ["terminal", "plots", "tables", "search", "messages"] as const;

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
  // One form for the three sources: function <expression> [<range>], points <point>... and data <file> <range> [<sheet>...].
  ["plot add <source> <value>...", "Add a plot of a function of x, typed points or a range of a data file"],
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

/** One option of a command, every key given. */
const option = (name: string, value: string, summary: string, example: string | null = null, details: readonly string[] = []): CommandOptionDefinition =>
  ({ name, value, summary, details, example, listed: true });
/** One of LabForge's commands: listed, with no options unless given. */
const command = (definition: Omit<CommandDefinition, "listed" | "options" | "defaultOption" | "details" | "example"> & Partial<CommandDefinition>): DefinedCommand =>
  defineCommand({ listed: true, options: [], defaultOption: null, details: [], example: null, ...definition });

const lower = (text: string) => text[0].toLowerCase() + text.slice(1);
/** LabForge's own editor options are commands of their own (`mathpreview on`); the shell's are forms of `editor`. */
const optionCommands: DefinedCommand[] = latexToggles.map(item => command({
  name: item.name, group: "Editor", summary: `Show or set ${lower(item.label)}`,
  alone: { value: "[on|off]", summary: `Show or set ${lower(item.label)}` }, example: `${item.name} on`, document: false,
}));

/** LabForge's own commands (`defineCommand`), in help order; help, usage and completion come from these. */
export const APP_COMMANDS: DefinedCommand[] = [
  command({ name: "tabs", group: "File", summary: "List the open reports", alone: { value: "", summary: "List the open reports" },
    details: ["The numbers are positions; they shift when a report opens or closes."], document: false }),
  command({ name: "tab", group: "File", summary: "Switch to an open report", alone: { value: "<number>", summary: "Switch to the open report at a position" },
    details: ["The number is the position shown by tabs."], example: "tab 2", document: true }),
  command({ name: "finder", group: "File", summary: "Show the report, a file or all open files in Finder", alone: { value: "[<file>|all]", summary: "Show the report folder, a file or all open files" },
    details: ["With no value, the report folder is shown; all shows every open file."], example: "finder references.bib", document: true }),
  command({ name: "files", group: "View", summary: "List files or show hidden ones in the inspector", alone: { value: "", summary: "List the report's files" },
    options: [option("hidden", "[on|off]", "Show or set whether hidden files are listed", "files hidden on")],
    details: ["Listing files needs an open report; the hidden form works at any time."], example: "files hidden on", document: false }),
  command({ name: "hidden", group: "View", summary: "Show or set whether hidden files are listed", alone: { value: "[on|off]", summary: "Show or set whether hidden files are listed" },
    example: "hidden on", document: false }),
  command({ name: "pdf", group: "View", summary: "Show the PDF preview, or set whether it follows the cursor", alone: { value: "", summary: "Show the PDF preview" },
    options: [option("follow", "[on|off]", "Show or set whether the PDF keeps the cursor's line in view", "pdf follow on")], example: "pdf follow on", document: true }),
  HEALTH_COMMAND,
  ...optionCommands,
  command({ name: "preset", group: "Document", summary: "Show or select the report style", alone: { value: "[<name>]", summary: "Show or select the report style" },
    details: ["Names come from the active report's .settings.tex.", "Edits the class line of main.tex; undo reverts it."], example: "preset thesis", document: true }),
  command({ name: "language", group: "Document", summary: "Show or set the document language", alone: { value: "[greek|english]", summary: "Show or set the document language" },
    details: ["Edits the class line of main.tex; undo reverts it."], example: "language english", document: true }),
  command({ name: "bibliography", group: "Document", summary: "Show or set whether the report has a bibliography", alone: { value: "[on|off]", summary: "Show or set whether the report has a bibliography" },
    details: ["On reads references.bib and runs the bibliography tool; write \\mybibliography where the list belongs."], example: "bibliography on", document: true }),
  command({ name: "latex", group: "Document", summary: "List LaTeX commands or show one command's entry", alone: { value: "[<command>|<topic>]", summary: "List the report commands, a topic's, or show one command's entry" },
    options: [
      option("packages", "", "List packages included by LabForge and declared by this report"),
      option("new", "<name> <arguments> <body>...", "Define a command of your own for this report"),
    ],
    details: ["Names work with or without the backslash.", "Hovering a command in the editor shows the same entry.", "A new command is written to the preamble of main.tex and then completes like the others."],
    example: "latex textwidth", document: true }),
  command({ name: "relabel", group: "Document", summary: "Rename a label and every reference to it", alone: { value: "<old> <new>", summary: "Rename a label and every reference to it" },
    example: "relabel fig:a fig:setup", document: true }),
  command({ name: "build", group: "Document", summary: "Build the report PDF, or set whether Save also builds it", alone: { value: "", summary: "Build the report PDF with the selected builder" },
    options: [option("save", "[on|off]", "Show or set whether Save also builds the PDF", "build save on")],
    details: ["Press Ctrl+C to cancel the build while it runs."], example: "build save on", document: true }),
  command({ name: "cancel", group: "Document", summary: "Cancel the running build", alone: { value: "", summary: "Cancel the running build" },
    details: ["The last good PDF stays in the preview."], document: true }),
  command({ name: "status", group: "Document", summary: "Show the report's name, file count and unsaved state", alone: { value: "", summary: "Show the report's name, file count and unsaved state" }, document: true }),
  command({ name: "insights", group: "Document", summary: "Count the report's words and characters", alone: { value: "", summary: "Count words and characters in the text and in the source" },
    details: ["The text is an estimate of what a reader sees, without commands, math, comments, references and table cells.", "Files added with \\input or \\include count too."], example: "insights", document: true }),
  command({ name: "plots", group: "Plots and tables", summary: "List the report's plots and whether their data changed", alone: { value: "", summary: "List the report's plots" },
    details: ["Plots are the .tex files in plots/. Out of date means a data file changed since the plot was written."], document: true }),
  command({ name: "tables", group: "Plots and tables", summary: "List the report's tables and whether their data changed", alone: { value: "", summary: "List the report's tables" },
    details: ["Tables are the .tex files in tables/. Out of date means its data file changed since the table was written."], document: true }),
  command({ name: "helper", group: "Help", summary: "Show the writing helper", alone: { value: "", summary: "Show the class options, settings and commands of a report" }, example: "helper", document: false }),
  // The item commands' help is the shell's; they are listed with the report's plots and tables, not as Items.
  ...[plotCommand, tableCommand].map(({ defined }) => ({ ...defined, definition: { ...defined.definition, group: "Plots and tables" } })),
];

/** The help groups in menu order: File, Edit, View, Editor, Document, Help, then Plots and tables (bottom panes, not a
 * menu) and Console last. */
const GROUP_ORDER = ["File", "Edit", "View", "Editor", "Document", "Help", "Plots and tables", "Console"];

// The shared commands' help comes only from the shell; LabForge's own entries follow, from their definitions.
const shellCatalog = createHelpCatalog({ shared: SHARED, commands: APP_COMMANDS, noDocumentMessage: `Open a ${config.document.noun} first.` });
export const catalog: HelpCatalog = {
  ...shellCatalog,
  groups: [...shellCatalog.groups].sort(([a], [b]) => GROUP_ORDER.indexOf(a) - GROUP_ORDER.indexOf(b)),
};
