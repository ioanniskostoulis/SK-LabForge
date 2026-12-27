// Licensed under the GNU General Public License v2 or later. See LICENSE.
import type { ConsoleRow } from "forge-shell/app/terminal";
import { commandCategories, standardCommands, type TexCommand } from "./tex-commands";
import { reportPackages, type ReportPackages } from "./report-packages";

/** One key of a framework command, as in the Keys list of `documentation/user/FRAMEWORK.md`. */
export interface FrameworkKey {
  name: string;
  description: string;
  values?: readonly string[];
  /** Older values the class still takes: not offered, and not marked as mistakes. */
  accepted?: readonly string[];
  /** What the key does when it is left out, written to follow "Default: ". */
  default?: string;
}

/** One framework command: what the editor hover, completion and the Terminal `latex` verb show. */
export interface FrameworkCommand {
  /** The control sequence without its backslash, with a trailing `*` for the starred form. */
  name: string;
  syntax: string;
  description: string;
  example: string;
  /** Names from `frameworkKeys` that the command takes in square brackets. */
  keys: readonly string[];
  /** Inserted by completion after the backslash; `{}` and `[]` are the cursor stops, the first one wins. */
  snippet: string;
}

const placeValues = ["top", "bottom", "span", "span-top", "span-bottom", "wrap", "wrap-left"] as const;

/** The keys shared by the `\my…` commands; every command uses the same names. */
export const frameworkKeys: Record<string, FrameworkKey> = {
  label: { name: "label", description: "Name that \\myref uses", default: "a kind prefix and the file name, such as fig:photo" },
  caption: { name: "caption", description: "Caption text, with braces around any comma", default: "none, so the block has no number" },
  subcaption: { name: "subcaption", description: "For several files, a text under each one after its letter, each in braces in an outer pair: {{Before}, {After}} gives (a) Before and (b) After, and {} gives only the letter", default: "none, so no letters" },
  width: { name: "width", description: "A length such as 8cm, or a fraction of the column such as 0.5; with several files, the width of each", default: "the column width" },
  height: { name: "height", description: "A length such as 6cm", default: "set by the width" },
  "caption-align": { name: "caption-align", description: "Alignment of this caption only", values: ["justify", "center", "left", "right"], default: "set by caption-align in \\labforgesetup (justify)" },
  "caption-width": { name: "caption-width", description: "Width of this caption only: a length such as 8cm, or a fraction of the column such as 0.8", default: "as wide as the block" },
  "header-align": { name: "header-align", description: "Where the other headings sit when one wraps onto more lines: its first line, halfway or its last", values: ["top", "middle", "bottom"], default: "set by header-align in \\labforgesetup (middle)" },
  hyphenate: { name: "hyphenate", description: "Hyphenation in this caption only", values: ["true", "false"], default: "set by caption-hyphenate in \\labforgesetup (true)" },
  place: { name: "place", description: "Where the block goes", values: placeValues, accepted: ["here"], default: "here" },
  spread: { name: "spread", description: "Row height as a line spread of its own, such as 1.2", default: "one line of the grid" },
  depth: { name: "depth", description: "Heading levels in the table of contents", values: ["1", "2", "3"], default: "3" },
  header: { name: "header", description: "Running header text", default: "none" },
  title: { name: "title", description: "Report title", default: "not printed" },
  author: { name: "author", description: "Author names; \\\\ starts a new line", default: "not printed" },
  conducted: { name: "conducted", description: "Date the work was conducted", default: "not printed" },
  submitted: { name: "submitted", description: "Date the report was submitted", default: "not printed" },
  institution: { name: "institution", description: "Institution name; \\\\ starts a new line", default: "not printed" },
  subtitle: { name: "subtitle", description: "Subtitle under the title", default: "not printed" },
  email: { name: "email", description: "Contact email address", default: "not printed" },
  orcid: { name: "orcid", description: "ORCID identifier", default: "not printed" },
  degree: { name: "degree", description: "Degree or kind of work, such as Diploma thesis", default: "not printed" },
  supervisor: { name: "supervisor", description: "Supervisor's name", default: "not printed" },
  date: { name: "date", description: "Date or year", default: "the current year" },
};

/** The keys that mean something else in one command: the place of a thesis is a city, and formulas only run across the columns. */
const formulaPlace: FrameworkKey = { ...frameworkKeys.place, values: ["span"] };
const commandOwnKeys: Record<string, Record<string, FrameworkKey>> = {
  mythesis: { place: { name: "place", description: "City, printed before the date", default: "not printed" } },
  myformula: { place: formulaPlace }, "myformula*": { place: formulaPlace }, myreaction: { place: formulaPlace }, "myreaction*": { place: formulaPlace },
};
/** A key as one command takes it, or undefined when no command has a key of that name. */
export const frameworkKey = (command: string, key: string): FrameworkKey | undefined => commandOwnKeys[command]?.[key] ?? frameworkKeys[key];

/** One short line for a key, as the hover card, the key completion and Terminal help show it: what it is, its values and its default. */
export function keyTip(key: FrameworkKey): string {
  return `${key.description}${key.values?.length ? `: ${key.values.join(", ")}` : ""}.${key.default ? ` Default: ${key.default}.` : ""}`;
}

const entry = (name: string, syntax: string, description: string, example: string, keys: readonly string[], snippet = `${name}{}`): FrameworkCommand =>
  ({ name, syntax, description, example, keys, snippet });

/** The owner's keep list from `documentation/user/FRAMEWORK.md`. It follows the framework when the framework changes. */
export const frameworkCommands: readonly FrameworkCommand[] = [
  entry("myfigure", "\\myfigure[<keys>]{<file>, …}", "Insert an image from graphics/, or several side by side", "\\myfigure[caption={Setup.}, subcaption={{Before}, {After}}]{before.png, after.png}", ["label", "caption", "subcaption", "caption-align", "caption-width", "hyphenate", "width", "height", "place"]),
  entry("myplot", "\\myplot[<keys>]{<file>, …}", "Insert a pgfplots file from plots/, or several side by side", "\\myplot[caption={Absorbance.}, place=span]{absorbance}", ["label", "caption", "subcaption", "caption-align", "caption-width", "hyphenate", "width", "height", "place"]),
  entry("mytable", "\\mytable[<keys>]{<file>}", "Insert a table file from tables/", "\\mytable[caption={Mass, time and yield.}]{yields}", ["label", "caption", "caption-align", "caption-width", "hyphenate", "width", "spread", "header-align", "place"]),
  entry("myformula", "\\myformula[<keys>]{<math>}", "Write a formula; & aligns rows, each \\\\ row gets a number and \\nonumber leaves one out", "\\myformula[label=equilibrium]{K = \\frac{[C]}{[A][B]}}", ["label", "place"]),
  entry("myformula*", "\\myformula*[<keys>]{<math>}", "Write a formula without numbers; & aligns rows", "\\myformula*{\\Delta G &= \\Delta H - T\\Delta S \\\\ &= -RT \\ln K}", ["place"], "myformula*{}"),
  entry("myreaction", "\\myreaction[<keys>]{<formula>}", "Write an mhchem reaction numbered R1, R2…; with \\\\ each row gets a number, & aligns them, \\ce{…} holds the chemistry and \\nonumber leaves a row out", "\\myreaction[label=formation]{2H2 + O2 -> 2H2O}", ["label", "place"]),
  entry("myreaction*", "\\myreaction*[<keys>]{<formula>}", "Write an mhchem reaction without numbers; with \\\\ the rows are aligned on &", "\\myreaction*{2H2 + O2 -> 2H2O}", ["place"], "myreaction*{}"),
  entry("mysection", "\\mysection[<keys>]{<title>}", "Start a section", "\\mysection[label=intro]{Introduction}", ["label"]),
  entry("mysection*", "\\mysection*{<title>}", "Start a section without a number, a label or a line in the table of contents", "\\mysection*{Abstract}", [], "mysection*{}"),
  entry("mysubsection", "\\mysubsection[<keys>]{<title>}", "Start a subsection", "\\mysubsection{Method}", ["label"]),
  entry("mysubsection*", "\\mysubsection*{<title>}", "Start a subsection without a number, a label or a line in the table of contents", "\\mysubsection*{Abstract}", [], "mysubsection*{}"),
  entry("mysubsubsection", "\\mysubsubsection[<keys>]{<title>}", "Start a subsubsection", "\\mysubsubsection{Reagents}", ["label"]),
  entry("mysubsubsection*", "\\mysubsubsection*{<title>}", "Start a subsubsection without a number, a label or a line in the table of contents", "\\mysubsubsection*{Abstract}", [], "mysubsubsection*{}"),
  entry("myappendix", "\\myappendix[<keys>]{<title>}", "Start an appendix after the last section, lettered A, B…", "\\myappendix[label=raw]{Raw data}", ["label"]),
  entry("mytableofcontents", "\\mytableofcontents[depth=<1 to 3>]", "Print the table of contents: sections, appendices and the bibliography with their pages", "\\mytableofcontents[depth=2]", ["depth"], "mytableofcontents"),
  entry("mysymbol", "\\mysymbol{<symbol>}{<meaning>}", "Write one line of a nomenclature: a symbol or abbreviation and its meaning, inside \\begin{mynomenclature}[title=, width=]", "\\mysymbol{DP}{degree of polymerisation}", [], "mysymbol{}{}"),
  entry("myreport", "\\myreport[<keys>]", "Write a report's title block; \\\\ in a value starts a new line", "\\myreport[title={Titration}, author={A. Author \\\\ B. Author}]", ["header", "title", "author", "conducted", "submitted", "institution"], "myreport[]"),
  entry("mythesis", "\\mythesis[<keys>]", "Write a thesis title block; \\\\ in a value starts a new line", "\\mythesis[title={Nitrogen fixation}, author={A. Author}, institution={University \\\\ Department}, place={Athens}]", ["title", "subtitle", "author", "email", "orcid", "degree", "supervisor", "institution", "place", "date"], "mythesis[]"),
  entry("mylineskip", "\\mylineskip", "Leave one blank line of the grid", "\\mylineskip", [], "mylineskip"),
  entry("mytoday", "\\mytoday", "Write today's date", "\\mytoday", [], "mytoday"),
  entry("myref", "\\myref[nom]{<label>, …}", "Refer by name and number to figures, plots, tables, formulas, reactions, sections or appendices", "\\myref{fig:photo, tab:yields}", []),
  entry("myref*", "\\myref*{<label>}", "Refer to an equation or reaction by its number alone", "\\myref*{equilibrium}", [], "myref*{}"),
  entry("mybibliography", "\\mybibliography", "Print the bibliography; needs the bibliography option", "\\mybibliography", [], "mybibliography"),
  entry("labforgesetup", "\\labforgesetup{<key>=<value>, …}", "Set margins, spacing, section and caption options in the preamble", "\\labforgesetup{margin=0.8in, margin-left=1in, line-spread=1.15}", [], "labforgesetup{}"),
];

/** The commands the open report defines itself, in the preamble of main.tex. */
let customCommands: readonly TexCommand[] = [];
let cachedCommands: readonly FrameworkCommand[] | null = null;
export function setCustomCommands(commands: readonly TexCommand[]): void { customCommands = commands; cachedCommands = null; }
export const getCustomCommands = (): readonly TexCommand[] => customCommands;

let packages: ReportPackages = reportPackages("\\documentclass{.labforge}");
export function setReportPackageSource(mainTex: string): void { packages = reportPackages(mainTex); cachedCommands = null; }
export function getReportPackages(): ReportPackages { return packages; }

/** LabForge's own commands, or none while main.tex is plain LaTeX: they come from the report class. */
export const reportCommands = (): readonly FrameworkCommand[] => packages.plain ? [] : frameworkCommands;

/** One report-aware catalogue shared by completion, search, hover and Terminal help. */
export function availableCommands(): readonly FrameworkCommand[] {
  if (cachedCommands) return cachedCommands;
  const found = new Map<string, FrameworkCommand>();
  for (const command of [...reportCommands(), ...customCommands]) if (!found.has(command.name)) found.set(command.name, command);
  for (const command of standardCommands) if ((command.package === "LaTeX" || packages.names.has(command.package)) && !found.has(command.name)) found.set(command.name, command);
  return cachedCommands = [...found.values()];
}

/** The entry for a command name, with or without its backslash and `*`; the starred form falls back to the plain one. LabForge's own commands come first, then the report's, then the standard ones. */
export function findFrameworkCommand(name: string): FrameworkCommand | undefined {
  const bare = name.replace(/^\\/, "");
  const search = (word: string) => availableCommands().find(command => command.name === word);
  return search(bare) ?? search(bare.replace(/\*$/, ""));
}

/** The keys a command takes, with their descriptions. */
export const commandKeys = (command: FrameworkCommand): FrameworkKey[] => command.keys.map(name => frameworkKey(command.name, name)!);

/** The command whose name the position `offset` of `line` touches, if the text there is a framework command. */
export function commandAt(line: string, offset: number): { command: FrameworkCommand; from: number; to: number } | null {
  for (const match of line.matchAll(/\\([a-zA-Z@]+)(\*?)/g)) {
    const from = match.index!;
    if (offset < from || offset > from + match[0].length) continue;
    const command = findFrameworkCommand(match[1] + match[2]);
    return command ? { command, from, to: from + 1 + match[1].length + (command.name.endsWith("*") ? 1 : 0) } : null;
  }
  return null;
}

/** The key list of the unfinished `[…]` just before the cursor in `\my…[a=b, ` text, or `null` when the cursor is not inside key brackets. */
export function keysContext(before: string): { command: FrameworkCommand; typed: string; used: string[] } | null {
  const open = /\\([a-zA-Z]+)\[((?:[^\]{}]|\{[^}]*\})*)$/.exec(before);
  const command = open && findFrameworkCommand(open[1]);
  if (!open || !command || !command.keys.length) return null;
  const parts = open[2].split(/,(?![^{]*\})/);
  return { command, typed: parts[parts.length - 1].trimStart(), used: parts.slice(0, -1).map(part => part.split("=")[0].trim()) };
}

/* `\myref[nom]`: the Greek nominative. Only "Πίνακας" changes form, so only articles that mark a subject matter. */

const nominativeArticles = new Set(["ο", "η", "οι"]);

/** True when the word right before a `\myref` is a nominative article (ο, η, οι, in any case, with or without an accent). */
export function afterNominativeArticle(before: string): boolean {
  const word = /([\p{L}]+)\s*$/u.exec(before)?.[1];
  if (!word) return false;
  return nominativeArticles.has(word.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""));
}

/** The text completion inserts for `\myref`: `\myref[nom]{}` after a nominative article, else `\myref{}`. */
export function refSnippet(before: string): string {
  return afterNominativeArticle(before) ? "myref[nom]{}" : "myref{}";
}

/* The Terminal `latex` verb. */

/** The topics of `latex <topic>` besides a command name. */
export const latexTopics = [...commandCategories, "packages", "custom"] as const;

/** The commands as Terminal entries; the shell sizes the label column. */
const listing = (commands: readonly FrameworkCommand[]): ConsoleRow[] =>
  commands.map(command => ({ type: "entry", label: command.name, comment: command.description.replace(/;.*$/, "") }));
const row = (label: string, comment: string): ConsoleRow => ({ type: "entry", label, comment });

/** `latex` lists LabForge's commands; topics list indexed commands, report packages or custom commands; `latex <command>` shows one entry. Returns `null` for an unknown name. */
export function latexHelp(arg: string): (string | ConsoleRow)[] | null {
  const topic = arg.trim().replace(/^\\/, "").toLowerCase();
  if (!topic) return ["latex <command> for details.", `latex <topic> lists more: ${latexTopics.join(", ")}.`, ...listing(reportCommands())];
  if (topic === "packages") {
    return [...(packages.plain ? [] : ["Included by LabForge:", ...packages.included.map(item => row(item.name, `${item.description}; ${item.gives}`))]),
      "Added in this report:", ...(packages.added.length ? packages.added.map(name => row(name, "Declared in main.tex")) : ["No additional packages declared."])];
  }
  if (topic === "custom") return customCommands.length ? ["The commands this report defines.", ...listing(customCommands)] : ["No custom commands yet. Add one with latex new or in the preamble of main.tex."];
  if ((commandCategories as readonly string[]).includes(topic)) return listing(availableCommands().filter((command): command is TexCommand => "category" in command && command.category === topic));
  const command = findFrameworkCommand(arg);
  if (!command) return null;
  const keys = commandKeys(command);
  const source = (command as Partial<TexCommand>).package;
  return [
    row(command.syntax, command.description),
    ...(source ? [row("From", source)] : []),
    ...(keys.length ? ["Keys:", ...keys.map((key): ConsoleRow => ({ type: "usage", depth: 1, label: key.name, comment: keyTip(key) }))] : []),
    { type: "example", text: command.example },
  ];
}
