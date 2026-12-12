// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The toolbar's insert tools: families of report commands that write code at the cursor, and a search over them.
// They never format text; they only place a framework command (`documentation/user/FRAMEWORK.md`) where the cursor is.
import { DOCUMENT_ICONS, GRAPH_ICONS, MATH_ICONS, UI_ICONS } from "forge-shell/app/tool-icons";
import { FILE_ICONS } from "forge-shell/app/file-tree";
import { availableCommands, findFrameworkCommand, frameworkCommands, getReportPackages } from "./framework-commands";
import type { TexCommand } from "./tex-commands";
import { insertText, type ProjectFile } from "./file-browser";

export interface InsertTool { id: string; label: string; icon: string; /** The command without its backslash; `{}` and `[]` are cursor stops. */ snippet: string }
export interface InsertFamily { id: string; label: string; icon: string; tools: InsertTool[] }

const icons = {
  section: DOCUMENT_ICONS.heading1,
  subsection: DOCUMENT_ICONS.heading2,
  subsubsection: DOCUMENT_ICONS.heading3,
  appendix: DOCUMENT_ICONS.heading1,
  contents: DOCUMENT_ICONS.book,
  title: DOCUMENT_ICONS.heading,
  lineskip: DOCUMENT_ICONS.moveVertical,
  today: DOCUMENT_ICONS.calendar,
  setup: UI_ICONS.sliders,
  formula: MATH_ICONS.function,
  equation: DOCUMENT_ICONS.equal,
  reaction: DOCUMENT_ICONS.arrowRight,
  graphic: DOCUMENT_ICONS.image,
  plot: GRAPH_ICONS.chartLine,
  table: DOCUMENT_ICONS.table,
  reference: UI_ICONS.link,
  number: DOCUMENT_ICONS.hash,
  custom: DOCUMENT_ICONS.braces,
  newCommand: UI_ICONS.add,
  open: FILE_ICONS.other,
  bibliography: DOCUMENT_ICONS.book,
};

const tool = (id: string, label: string, icon: string): InsertTool => ({ id, label, icon, snippet: findFrameworkCommand(id)?.snippet ?? `${id}{}` });

/** The families, in toolbar order. Figures also lists the report's own files; see `figureTools`. */
export const insertFamilies: readonly InsertFamily[] = [
  { id: "insert-title", label: "Title", icon: icons.title, tools: [
    tool("myreport", "Report title", icons.title), tool("mythesis", "Thesis title", icons.title)] },
  { id: "insert-structure", label: "Structure", icon: icons.section, tools: [
    tool("mysection", "Section", icons.section), tool("mysubsection", "Subsection", icons.subsection), tool("mysubsubsection", "Subsubsection", icons.subsubsection), tool("myappendix", "Appendix", icons.appendix), tool("mytableofcontents", "Table of contents", icons.contents),
    tool("mylineskip", "Line skip", icons.lineskip), tool("mytoday", "Today's date", icons.today), tool("labforgesetup", "Setup options", icons.setup)] },
  { id: "insert-maths", label: "Maths", icon: icons.formula, tools: [
    tool("myformula", "Formula", icons.formula), tool("myequation", "Equation", icons.equation), tool("myreaction", "Reaction", icons.reaction)] },
  { id: "insert-figures", label: "Figures", icon: icons.graphic, tools: [
    tool("myfigure", "Figure", icons.graphic), tool("myplot", "Plots", icons.plot), tool("mytable", "Tables", icons.table)] },
  { id: "insert-references", label: "References", icon: icons.reference, tools: [
    tool("myref", "Reference", icons.reference), tool("myref*", "Reference by number", icons.number), tool("mybibliography", "Bibliography", icons.bibliography)] },
];

/** The Figures family followed by one tool for each file in `graphics/`, `plots/` and `tables/`, which writes the command with the file's name. */
export function figureTools(files: readonly ProjectFile[]): InsertTool[] {
  const family = insertFamilies.find(item => item.id === "insert-figures")!;
  const icon = (path: string) => path.startsWith("graphics/") ? icons.graphic : path.startsWith("plots/") ? icons.plot : icons.table;
  const own = files.filter(file => !file.hidden && insertText(file)).map(file => ({ id: `file:${file.path}`, label: file.path, icon: icon(file.path), snippet: insertText(file)!.slice(1) }));
  return [...family.tools, ...own];
}

export interface CommandHit { id: string; label: string; category: string; detail: string; snippet: string }

/**
 * The command finder searches every available command's name, syntax, description, example, keys and package.
 * A plain LaTeX file gets no LabForge command, nor the files those commands would place. Exact name prefixes rank first; all matches remain in the shell's scrollable results panel.
 */
export function searchCommands(query: string, files: readonly ProjectFile[] = [], custom: readonly TexCommand[] = []): CommandHit[] {
  const needle = query.trim().replace(/^\\/, "").toLowerCase();
  const terms = needle.split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const hits: (CommandHit & { rank: number })[] = [];
  const consider = (id: string, label: string, name: string, text: string, category: string, detail: string, snippet: string) => {
    const haystack = `${name} ${label} ${text}`.toLowerCase();
    const rank = !terms.every(term => haystack.includes(term)) ? -1 : name.toLowerCase().startsWith(needle) ? 0
      : name.toLowerCase().includes(needle) || label.toLowerCase().includes(needle) ? 1 : 2;
    if (rank >= 0) hits.push({ id, label, category, detail, snippet, rank });
  };
  const toolNames = new Map<string, { id: string; label: string; category: string }>();
  if (!getReportPackages().plain) for (const family of insertFamilies) {
    const tools = family.id === "insert-figures" ? figureTools(files) : family.tools;
    for (const item of tools) {
      const command = item.snippet.replace(/[{[].*$/s, "").toLowerCase();
      const own = item.id.startsWith("file:");
      if (own) consider(item.id, `\\${item.snippet}`, command, item.label, family.label, item.label, item.snippet);
      else toolNames.set(command, { id: item.id, label: item.label, category: family.label });
    }
  }
  const commands = new Map([...availableCommands(), ...custom].map(command => [command.name, command]));
  for (const command of commands.values()) {
    const tool = toolNames.get(command.name);
    const framework = frameworkCommands.includes(command);
    const source = "category" in command && command.category === "custom" ? "Custom"
      : "package" in command && typeof command.package === "string" ? command.package : framework ? "LabForge" : "Custom";
    const category = tool?.category ?? ("category" in command ? String(command.category).replace(/^./, letter => letter.toUpperCase()) : source);
    const id = tool?.id ?? (source === "Custom" ? `custom:${command.name}` : `std:${command.name}`);
    const text = [command.description, command.syntax, command.example, command.keys.join(" "), source, tool?.label ?? ""].join(" ");
    consider(id, `\\${command.name}`, command.name, text, category, command.description.replace(/;.*$/, ""), command.snippet);
  }
  return hits.sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label)).map(({ rank: _rank, ...hit }) => hit);
}

/** The report's own commands as a family: a form to define a new one, a jump to the preamble where they live, then each command. */
export function customTools(commands: readonly TexCommand[]): InsertTool[] {
  return [
    { id: "custom:new", label: "New command…", icon: icons.custom, snippet: "" },
    { id: "custom:goto", label: "Go to preamble", icon: icons.open, snippet: "" },
    ...commands.map(command => ({ id: `custom:${command.name}`, label: `\\${command.name}`, icon: icons.custom, snippet: command.snippet })),
  ];
}
