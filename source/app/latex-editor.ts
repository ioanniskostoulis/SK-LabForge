// Licensed under the GNU General Public License v2 or later. See LICENSE.
import { Compartment, EditorState, Prec, RangeSetBuilder, StateEffect, StateField, type Extension, type Range, type Text } from "@codemirror/state";
import { EditorView, rectangularSelection, scrollPastEnd, hoverTooltip, keymap } from "@codemirror/view";
import { bibliographyEntries, documentLabels, fileArgument, fileChoices, nameArgument, type CitationEntry } from "./references";
import katex from "katex";
import "katex/contrib/mhchem";
import { redo, toggleComment, undo, selectAll } from "@codemirror/commands";
import { HighlightStyle, StreamLanguage, StringStream, type StreamParser, codeFolding, foldAll, foldGutter, foldKeymap, foldService, foldable, indentUnit, syntaxHighlighting, unfoldAll } from "@codemirror/language";
import { acceptCompletion, closeBrackets, closeBracketsKeymap, completionStatus } from "@codemirror/autocomplete";
import { CompletionRegistry, editorCompletion, type CompletionItem, type PlacedCompletion } from "forge-shell/app/editor-completion";
import { gotoLine, selectNextOccurrence, selectSelectionMatches } from "@codemirror/search";
import { createEditorCard } from "forge-shell/app/editor-card";
import { createSurface, tokenPx } from "forge-shell/app/surface";
import { FindController, searchCount, type FindBar } from "forge-shell/app/find-bar";
export { searchCount, type FindBar } from "forge-shell/app/find-bar";
import { codeSummaries } from "./code-summaries";
import { showMinimap } from "@replit/codemirror-minimap";
import { Tag } from "@lezer/highlight";
import { UI_ICONS } from "forge-shell/app/tool-icons";
import { matchEnvironment } from "./editor-commands";
import { editorDefaults, type EditorSettings } from "./editor-settings";
import { codeEditorSetup, joinLines, sortLines, trimTrailingWhitespace, withoutKeys } from "forge-shell/app/code-editor";
import { availableCommands, commandAt, commandKeys, findFrameworkCommand, frameworkCommands, frameworkKey, getReportPackages, keysContext, keyTip, refSnippet, reportCommands, type FrameworkCommand } from "./framework-commands";
import { checkTex, type TexProblem } from "./tex-lint";
import { subcaptionSnippet } from "./subcaptions";
import type { BuildDiagnostic } from "../engine/tex-diagnostics";
import { texCommandNames } from "./tex-names";
import { CommandLanguageSession } from "./command-language";
import { mathAtCursor } from "./math-preview";
import { proseRanges } from "./spell-check";
import type { Speller } from "forge-shell/app/editor-spelling";
import { editorPreferenceExtension } from "forge-shell/app/editor-options";
import { showProblems } from "forge-shell/app/editor-problems";
import type { SourceProblem } from "forge-shell/app/messages";
import type { EditorPreferences } from "forge-shell/app/editor-preferences";
import { escaped, sourceRegions } from "./source-reader";
import { showContextMenu, type MenuEntry } from "forge-shell/app/context-menu";

// =====================================================================================================================
// GIVEN VALUES                                                                               @anchor latex-editor.given
// =====================================================================================================================
/** Commands that set up or define things (the preamble) are coloured as keywords; `\` and `&`, which lay out lines and cells, are too. */
const SETUP_COMMAND = /^\\(?:documentclass|usepackage|input|labforgesetup|(?:re)?newcommand|providecommand|def|(?:Re|Provide)?NewDocumentCommand|DeclareMathOperator|DeclareSIUnit|(?:re)?newenvironment|NewDocumentEnvironment)\*?$/;
/** The environments `\begin{` offers in every report, with their descriptions. */
const ENVIRONMENT_NAMES: readonly [string, string][] = [
  ["document", "Report body"], ["itemize", "Bulleted list"], ["enumerate", "Numbered list"],
  ["description", "Description list"], ["figure", "Figure float"], ["table", "Table float"],
  ["tabular", "Table rows"], ["equation", "Displayed equation"], ["center", "Centred text"],
  ["flushleft", "Left-aligned text"], ["flushright", "Right-aligned text"],
  ["quote", "Quotation"], ["quotation", "Long quotation"], ["verbatim", "Verbatim text"],
  ["minipage", "Box with its own width"],
];
/** The environments amsmath adds to the list when the report loads it. */
const AMSMATH_ENVIRONMENTS = ["equation*", "align", "align*", "aligned", "alignedat", "gather", "gather*", "multline", "multline*", "split", "cases", "matrix", "pmatrix", "bmatrix"];
/** The sectioning commands that fold, by level: a heading folds up to the next one of its level or above. */
const HEADING_LEVELS: Record<string, number> = { part: 0, chapter: 1, section: 2, mysection: 2, myappendix: 2, subsection: 3, mysubsection: 3, subsubsection: 4, mysubsubsection: 4, paragraph: 5 };
/** A line that starts with a sectioning command. */
const HEADING_PATTERN = /^\s*\\(part|chapter|section|subsection|subsubsection|mysection|myappendix|mysubsection|mysubsubsection|paragraph)\*?(?![a-zA-Z@])/;
/** How long a command rests under the pointer before its card opens. */
const COMMAND_HOVER_DELAY_MS = 350;
/** How long editing pauses before main.tex is checked for source problems. */
const SOURCE_CHECK_DELAY_MS = 180;
/** How long typing or the caret pauses before the math at the caret is previewed. */
const MATH_PREVIEW_DELAY_MS = 300;
/** How far before and after the caret the math preview looks for the expression, in characters. */
const MATH_SCAN_CHARS = 8192;
/** The math preview's place: its gap beside the caret and below the line, the margin it keeps from the editor's and window's edges, and its narrowest width, in px. */
const MATH_PREVIEW_SIDE_GAP_PX = 12;
const MATH_PREVIEW_LINE_GAP_PX = 10;
const MATH_PREVIEW_MARGIN_PX = 8;
const MATH_PREVIEW_MIN_WIDTH_PX = 160;

// =====================================================================================================================
// LATEX LANGUAGE                                                                          @anchor latex-editor.language
// The tokens the editor colours, the language CodeMirror parses with them, and the same runs for the welcome sketch.
// =====================================================================================================================
/** Highlight tags for the LaTeX token kinds; app.css colours them through the `syntax-*` classes. */
const latexTags = { command: Tag.define(), keyword: Tag.define(), environment: Tag.define(), comment: Tag.define(), math: Tag.define(), brace: Tag.define() };
type TokenKind = keyof typeof latexTags;
/** 0: ordinary text; 1: after \begin or \end, expecting "{"; 2: inside the environment name; 3: expecting the closing "}". */
type LatexState = { environment: 0 | 1 | 2 | 3 };

/** The LaTeX tokens the editor colours: commands, \begin/\end environment names, comments, math delimiters and braces. */
const latexParser: StreamParser<LatexState> = {
  name: "latex",
  startState: () => ({ environment: 0 }),
  token(stream, state): TokenKind | null {
    if (stream.sol()) state.environment = 0;
    if (state.environment === 1 && stream.eat("{")) { state.environment = 2; return "brace"; }
    if (state.environment === 2 && stream.eatWhile(/[^}\n]/)) { state.environment = 3; return "environment"; }
    if ((state.environment === 2 || state.environment === 3) && stream.eat("}")) { state.environment = 0; return "brace"; }
    state.environment = 0;
    if (stream.match(/^\\(?:begin|end)(?=\{)/)) { state.environment = 1; return "command"; }
    const command = stream.match(/^\\[a-zA-Z@]+\*?/) as RegExpMatchArray | null;
    if (command) return SETUP_COMMAND.test(command[0]) ? "keyword" : "command";
    if (stream.match(/^\\\\/)) return "keyword";
    if (stream.match(/^\\./)) return null;
    if (stream.eat("&")) return "keyword";
    if (stream.eat("%")) { stream.skipToEnd(); return "comment"; }
    if (stream.eat("{") || stream.eat("}")) return "brace";
    if (stream.match(/^\${1,2}/)) return "math";
    if (!stream.eatWhile(/[^\\%{}$&]/)) stream.next();
    return null;
  },
  tokenTable: latexTags,
  languageData: { commentTokens: { line: "%" }, closeBrackets: { brackets: ["(", "[", "{", "$"] } },
};
/** LaTeX as CodeMirror parses it, for main.tex, the files beside it and the Plots and Tables code. */
export const latexLanguage = StreamLanguage.define<LatexState>(latexParser);

/** One line cut into runs by the editor's own tokenizer, each with its token kind (`null` for plain text); the welcome page colours its sketch with it. */
export function latexRuns(line: string): { text: string; kind: TokenKind | null }[] {
  const runs: { text: string; kind: TokenKind | null }[] = [];
  const stream = new StringStream(line, 4, 4), state = latexParser.startState!(4);
  while (!stream.eol()) {
    stream.start = stream.pos;
    const kind = latexParser.token(stream, state) as TokenKind | null;
    if (stream.pos === stream.start) stream.next();
    runs.push({ text: stream.current(), kind });
  }
  return runs;
}

/** The token kinds as the `syntax-*` classes app.css colours. */
export const latexHighlight = HighlightStyle.define((Object.keys(latexTags) as TokenKind[]).map(kind => ({ tag: latexTags[kind], class: `syntax-${kind}` })));

// =====================================================================================================================
// COMPLETION                                                                            @anchor latex-editor.completion
// What the editor offers as you type: environment names, files, citation keys and labels, keys and commands.
// =====================================================================================================================
/** Where the caret goes in an inserted command: inside its first `{}` or `[]`, or after it when it has none. */
function snippetItem(snippet: string, detail: string): CompletionItem {
  const stops = [snippet.indexOf("{"), snippet.indexOf("[")].filter(index => index >= 0);
  return { label: `\\${snippet}`, insert: `\\${snippet}`, detail, kind: "function", ...(stops.length ? { caret: Math.min(...stops) + 2 } : {}) };
}
/** Before the caret on this line, a `%` that is not escaped starts a comment, where nothing is offered. */
const inComment = (before: string) => /(^|[^\\])%/.test(before);

/** The report's files, as project paths, for the names `\myfigure`, `\myplot` and `\mytable` offer. */
let projectFileNames: readonly string[] = [];
/** The report's files, for the file completion; the editor sets them with its own list. */
export function setProjectFileNames(files: readonly string[]): void { projectFileNames = files; }
let citationEntries: readonly CitationEntry[] = [];
/** The keys `\cite{` offers: the entries of the report's references.bib. */
export function setCitationSource(bib: string | null): void { citationEntries = bib ? bibliographyEntries(bib) : []; }

/**
 * LabForge's completion as the shell's registry (editorCompletion): environment names inside `\begin{}` and `\end{}`,
 * files in `\myfigure`, `\myplot` and `\mytable`, citation keys and labels, the keys and values inside a framework
 * command's `[…]`, every available command after a backslash, and LabForge's own `my…` commands without it.
 */
export const latexCompletions = new CompletionRegistry();

/**
 * The lists that make sense with nothing typed (files, citation keys, labels and keys) open right after the `{` or `[`
 * that starts them and after each `, ` (the shell's `opensEmpty`); `argument` reads the one the caret is in.
 */
const opensArgument = (argument: (before: string) => { typed: string } | null | undefined) => ({ before }: { before: string }) =>
  /[{\[,\s]$/.test(before) && !inComment(before) && argument(before)?.typed === "";
const uncomment = (text: string) => text.split("\n").map(line => line.replace(/(^|[^\\])%.*$/, "$1")).join("\n");

/** Environment names inside `\begin{…}` and `\end{…}`; `\end{` lists the environments still open first. Package names come from the open report. */
latexCompletions.register({
  id: "environments", word: /[a-zA-Z*@]*$/, when: /\\(?:begin|end)\{[a-zA-Z*@]*$/, after: /^[a-zA-Z*@]*/,
  items: query => {
    if (inComment(query.before)) return [];
    const found = /\\(begin|end)\{([a-zA-Z*@]*)$/.exec(query.before)!;
    const names = new Map(ENVIRONMENT_NAMES);
    const packages = getReportPackages().names;
    if (packages.has("amsmath")) for (const name of AMSMATH_ENVIRONMENTS) names.set(name, "Mathematics environment (amsmath)");
    if (packages.has("multicol")) names.set("multicols", "Text in columns (multicol)");
    if (packages.has("pgfplots")) { names.set("tikzpicture", "TikZ drawing"); names.set("axis", "Plot axes (pgfplots)"); }
    const source = query.textBefore();
    for (const match of uncomment(source).matchAll(/\\(?:newenvironment|renewenvironment|NewDocumentEnvironment|RenewDocumentEnvironment)\*?\s*\{([a-zA-Z][a-zA-Z*@]*)\}/g)) names.set(match[1], "Defined in this report");
    let order = [...names.keys()];
    const open: string[] = [];
    if (found[1] === "end") {
      const stack: string[] = [];
      for (const match of uncomment(source.slice(0, source.length - found[0].length)).matchAll(/\\(begin|end)\{([a-zA-Z][a-zA-Z*@]*)\}/g)) {
        if (match[1] === "begin") stack.push(match[2]);
        else if (stack.at(-1) === match[2]) stack.pop();
      }
      for (const name of stack.reverse()) if (!open.includes(name)) open.push(name);
      order = [...open, ...order.filter(name => !open.includes(name))];
    }
    return order.filter(name => name !== found[2]).map(name => ({ label: name, detail: open.includes(name) ? "Open environment" : names.get(name), kind: "type" as const }));
  },
});

/** The report's files for `\myfigure`, `\myplot` and `\mytable`, those already listed left out, found anywhere in their name. */
latexCompletions.register({
  id: "files", word: /[^,{}\s]*$/, after: /^[^,{}]*/, match: "anywhere", opensEmpty: opensArgument(fileArgument),
  items: query => {
    if (inComment(query.before)) return [];
    const file = fileArgument(query.before);
    if (!file) return [];
    const listed = /\{([^{}]*)$/.exec(query.before)![1].split(",").slice(0, -1).map(name => name.trim());
    return fileChoices(file.kind, projectFileNames, listed).filter(choice => choice.name !== file.typed).map(choice => ({ label: choice.name, detail: choice.detail, kind: "variable" as const }));
  },
});

/** Keys inside `\cite{…}`, and labels inside `\myref{…}` or `\ref{…}`, found anywhere in the name. */
latexCompletions.register({
  id: "names", word: /[^,{}\s]*$/, after: /^[^,{}\s]*/, match: "anywhere", opensEmpty: opensArgument(nameArgument),
  items: query => {
    if (inComment(query.before) || fileArgument(query.before)) return [];
    const found = nameArgument(query.before);
    if (!found) return [];
    const names = found.kind === "citation" ? citationEntries.map(entry => ({ name: entry.key, detail: entry.detail })) : documentLabels(query.textBefore() + query.after);
    return names.filter(entry => entry.name !== found.typed).map(entry => ({ label: entry.name, detail: entry.detail, kind: "variable" as const }));
  },
});

/** Key names, and the values of a key, inside the `[…]` of a framework command. */
latexCompletions.register({
  id: "keys", word: /[a-z-]*$/, opensEmpty: opensArgument(keysContext),
  items: query => {
    const found = keysContext(query.before);
    if (!found) return [];
    const value = /^([a-z-]+)=([\w-]*)$/.exec(found.typed);
    if (value) {
      const key = commandKeys(found.command).find(candidate => candidate.name === value[1]);
      return (key?.values ?? []).filter(item => item !== value[2]).map(item => ({ label: item, kind: "constant" as const }));
    }
    // Key names open by themselves after `[` or `,`, or once a letter is typed.
    if (!/^[a-z]*$/.test(found.typed) || (!found.typed && !/[\[,]\s*$/.test(query.before))) return [];
    return commandKeys(found.command).filter(key => !found.used.includes(key.name))
      .map(key => key.name === "subcaption"
        ? { label: key.name, detail: keyTip(key), ...subcaptionSnippet(query.after), kind: "variable" as const }
        : { label: key.name, detail: keyTip(key), insert: `${key.name}=`, kind: "variable" as const });
  },
});

/** Every available command that extends the typed `\prefix`, from one letter on. */
latexCompletions.register({
  id: "commands", word: /\\[a-zA-Z]*$/,
  items: query => {
    if (query.word.length < 2 || inComment(query.before)) return [];
    const before = query.before.slice(Math.max(0, query.before.length - query.word.length - 40), query.before.length - query.word.length);
    return availableCommands().filter(command => `\\${command.name}` !== query.word && command.name !== "myref*")
      .map(command => snippetItem(command.name === "myref" ? refSnippet(before) : command.snippet, command.description.replace(/;.*$/, "")));
  },
});

/**
 * LabForge's own commands offered without the backslash: `mypl` offers `\myplot{}`, and taking it writes the backslash.
 * It starts at three letters (`myp`), never inside a longer word, an escape or a comment, and offers only the `my…`
 * commands, so ordinary words do not open the list.
 */
latexCompletions.register({
  id: "bare", word: /[a-z]+$/, match: "anywhere",
  items: query => {
    if (!/^my[a-z]+$/.test(query.word) || query.word.length < 3) return [];
    const before = query.before.slice(0, query.before.length - query.word.length);
    if (/[a-zA-Z@\\]$/.test(before) || inComment(before)) return [];
    return reportCommands().filter(command => command.name.startsWith(query.word) && command.name !== query.word && command.name !== "myref*")
      .map(command => snippetItem(command.name === "myref" ? refSnippet(before.slice(-40)) : command.snippet, command.description.replace(/;.*$/, "")));
  },
});

/** The completions at `position` of `text`, as the editor asks for them; for tests and the Terminal. */
export function completeLatex(text: string, position = text.length): { from: number; items: PlacedCompletion[] } | null {
  const lineStart = text.lastIndexOf("\n", position - 1) + 1, lineEnd = text.indexOf("\n", position);
  return latexCompletions.complete(text.slice(lineStart, position), position, { after: text.slice(position, lineEnd < 0 ? text.length : lineEnd), textBefore: () => text.slice(0, position) });
}

// =====================================================================================================================
// FOLDING, ENTER AND BRACKETS                                                              @anchor latex-editor.folding
// Pure steps on the text: what folds, what Enter writes after \begin or between brackets, and bracket depths.
// =====================================================================================================================
/** A foldable region that starts on the line beginning at `lineStart`, or `null`. */
export function latexFoldRange(state: EditorState, lineStart: number): { from: number; to: number } | null {
  const doc = state.doc;
  const line = doc.lineAt(lineStart);
  const heading = HEADING_PATTERN.exec(line.text);
  if (heading) {
    const level = HEADING_LEVELS[heading[1]];
    let last = line.number;
    for (let number = line.number + 1; number <= doc.lines; number++) {
      const text = doc.line(number).text;
      const next = HEADING_PATTERN.exec(text);
      if ((next && HEADING_LEVELS[next[1]] <= level) || /^\s*\\end\{document\}/.test(text)) break;
      last = number;
    }
    while (last > line.number && !doc.line(last).text.trim()) last--;
    return last > line.number ? { from: line.to, to: doc.line(last).to } : null;
  }
  const begin = /\\begin\{([^}]+)\}/.exec(line.text);
  if (begin && begin[1] !== "document") {
    const name = begin[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const token = new RegExp(`\\\\(begin|end)\\{${name}\\}`, "g");
    let depth = 0;
    for (let number = line.number; number <= doc.lines; number++) {
      const raw = doc.line(number).text;
      // A comment starts at a % that is not escaped; after \\ (a line break) it is one.
      const comment = [...raw.matchAll(/%/g)].find(match => !escaped(raw, match.index))?.index;
      const text = comment === undefined ? raw : raw.slice(0, comment);
      for (const match of text.matchAll(token)) {
        if (number === line.number && match.index! < begin.index) continue;
        depth += match[1] === "begin" ? 1 : -1;
        if (depth === 0) return number > line.number + 1 ? { from: line.to, to: doc.line(number - 1).to } : null;
      }
    }
  }
  return null;
}

/* Auto-closing environments. */

/** After `\begin{name}` at the end of a line, Enter opens an indented line and adds `\end{name}` below, unless the environment is already closed. */
export function closeEnvironment(view: { state: EditorState; dispatch: EditorView["dispatch"] }): boolean {
  const { state } = view;
  const selection = state.selection.main;
  if (!selection.empty) return false;
  const line = state.doc.lineAt(selection.head);
  const before = state.sliceDoc(line.from, selection.head);
  const after = state.sliceDoc(selection.head, line.to);
  const begin = /\\begin\{([^}]+)\}(?:\[[^\]]*\]|\{[^}]*\})*\s*$/.exec(before);
  if (!begin || after.trim() || begin[1] === "document") return false;
  const name = begin[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let balance = 0;
  for (const match of state.sliceDoc(selection.head).matchAll(new RegExp(`\\\\(begin|end)\\{${name}\\}`, "g"))) {
    balance += match[1] === "begin" ? 1 : -1;
    if (balance < 0) return false;
  }
  const indent = /^\s*/.exec(line.text)![0];
  const inner = `\n${indent}${state.facet(indentUnit)}`;
  view.dispatch({ changes: { from: selection.head, to: line.to, insert: `${inner}\n${indent}\\end{${begin[1]}}` },
    selection: { anchor: selection.head + inner.length }, scrollIntoView: true, userEvent: "input" });
  return true;
}

/** Enter between a matching `[]`, `{}` or `()` puts the cursor on an indented line of its own and the closer on the line below. */
export function explodeBrackets(view: { state: EditorState; dispatch: EditorView["dispatch"] }): boolean {
  const { state } = view;
  const selection = state.selection.main;
  if (!selection.empty) return false;
  const head = selection.head;
  const pair = state.sliceDoc(Math.max(0, head - 1), head + 1);
  if (!["[]", "{}", "()"].includes(pair)) return false;
  const indent = /^\s*/.exec(state.doc.lineAt(head).text)![0];
  const inner = `\n${indent}${state.facet(indentUnit)}`;
  view.dispatch({ changes: { from: head, insert: `${inner}\n${indent}` }, selection: { anchor: head + inner.length }, scrollIntoView: true, userEvent: "input" });
  return true;
}

/* Bracket pair colors and whitespace in selections. */

/**
 * Depth of each brace, square bracket and parenthesis, skipping comments and escaped brackets. A closer only closes an opener of its own kind,
 * so a stray `)` such as the one in "1) first" neither counts nor changes the depth. Returns `[position, depth]` pairs within `[from, to)`.
 */
export function bracketDepths(text: string, from: number, to: number): [number, number][] {
  const out: [number, number][] = [];
  const open: string[] = [];
  const pairs: Record<string, string> = { "}": "{", "]": "[", ")": "(" };
  for (let index = 0; index < to && index < text.length; index++) {
    const char = text[index];
    if (char === "\\") { index++; continue; }
    if (char === "%") { const end = text.indexOf("\n", index); if (end < 0) break; index = end; continue; }
    if (char === "{" || char === "[" || char === "(") { if (index >= from) out.push([index, open.length]); open.push(char); }
    else if (pairs[char]) {
      // Close the nearest opener of this kind, and anything left open inside it.
      const at = open.lastIndexOf(pairs[char]);
      if (at < 0) continue;
      open.length = at;
      if (index >= from) out.push([index, open.length]);
    }
  }
  return out;
}

// =====================================================================================================================
// HOVER, PREFERENCES AND PROBLEMS                                                         @anchor latex-editor.problems
// The command card on hover, the shell's editor preferences, and the source and build problems with their minimap.
// =====================================================================================================================
/** The hover card for a command, drawn by the shell: syntax, description, where it comes from, keys and an example. */
export function commandTooltip(command: FrameworkCommand): HTMLElement {
  // A standard or custom command also says where it comes from.
  const source = (command as { package?: string }).package;
  return createEditorCard({ syntax: command.syntax, description: command.description, source: source ? `From ${source}.` : null,
    keys: commandKeys(command).map(key => ({ name: key.name, description: keyTip(key) })), example: command.example || null });
}

const commandHover = hoverTooltip((view, position) => {
  const line = view.state.doc.lineAt(position);
  const found = commandAt(line.text, position - line.from);
  if (!found) return null;
  return { pos: line.from + found.from, end: line.from + found.to, above: true, create: () => ({ dom: commandTooltip(found.command) }) };
}, { hoverTime: COMMAND_HOVER_DELAY_MS });

/* Source and build problems mark the exact text with a quiet tint and straight underline; hover explains it. */

/*
 * The editor preferences are the shell's (editorPreferenceExtension): caret, brackets, highlight, gutter, view and text,
 * and its spell check with the desktop's English and Greek dictionaries. LabForge gives only where the prose is: the text
 * of the document body outside commands, keys, references, paths and math (spell-check.ts). main.ts connects the store
 * and the desktop's spelling once, before any editor is made.
 */
let preferenceHost: { preferences: EditorPreferences; speller: Speller | null } | null = null;
/** Connect the shell's preference store and the desktop's spelling that every LaTeX editor reads. */
export function connectEditorPreferences(preferences: EditorPreferences, speller: Speller | null): void {
  preferenceHost = { preferences, speller };
}
const latexProse = (state: EditorState) => proseRanges(state.doc.toString(), state.field(sourceRegions, false) ?? undefined);
/**
 * The shell's editor preferences for a LaTeX editor, redrawn as they change. main.tex's minimap is LabForge's, which marks
 * the problems (diagnosticMinimap), so `ownMinimap` leaves the shell's out there; the other editors take the shell's.
 */
export function latexPreferences(ownMinimap = false): Extension {
  if (!preferenceHost) return [];
  const { preferences, speller } = preferenceHost;
  const withoutMinimap: EditorPreferences = ownMinimap ? { get: () => ({ ...preferences.get(), minimap: false }), update: change => preferences.update(change), subscribe: listener => preferences.subscribe(listener) } : preferences;
  // Placed before the editor's own handlers, so the spelling menu on a misspelt word comes before the workspace menu.
  // `shell-editor` takes the shell's styles for the preferences (caret, gutter, active line, brackets, guides).
  return [sourceRegions, EditorView.editorAttributes.of({ class: "shell-editor" }), editorPreferenceExtension(withoutMinimap, { spelling: speller, prose: latexProse })];
}
const setSourceProblems = StateEffect.define<TexProblem[]>();
const setBuildProblems = StateEffect.define<TexProblem[]>();
/** The problems found in the source and by the last build; the shell draws them (showProblems), the minimap marks their lines. */
type ProblemState = { source: TexProblem[]; build: TexProblem[] };
const problemState = (source: TexProblem[], build: TexProblem[]): ProblemState => ({ source, build });
const texProblems = StateField.define<ProblemState>({
  create: () => problemState([], []),
  update: (value, tr) => {
    let source = tr.docChanged ? [] : value.source;
    let build = tr.docChanged ? [] : value.build;
    for (const effect of tr.effects) {
      if (effect.is(setSourceProblems)) source = effect.value;
      if (effect.is(setBuildProblems)) build = effect.value;
    }
    return source === value.source && build === value.build ? value : problemState(source, build);
  },
});
function problemsOf(text: string, projectFiles: readonly string[]): TexProblem[] {
  return checkTex(text, {
    isKnownCommand: name => !!findFrameworkCommand(name),
    isLatexCommand: name => texCommandNames.has(name) || !!findFrameworkCommand(name),
    suggestFrom: () => texCommandNames,
    commandKeys: name => frameworkCommands.find(command => command.name === name)?.keys,
    keyValues: (key, command) => frameworkKey(command, key)?.values,
    acceptedValues: (key, command) => frameworkKey(command, key)?.accepted,
    commandArgument: name => name === "input" ? "file" : /\{<([^>]+)>[^}]*\}/.exec(frameworkCommands.find(command => command.name === name)?.syntax ?? "")?.[1],
    projectFiles,
  });
}
/** main.tex's problems as the shell shows them: underlined in the editor, with the shell's tooltip on hover. */
export function sourceProblems(doc: Text, problems: readonly TexProblem[]): SourceProblem[] {
  return problems.filter(problem => problem.to > problem.from && problem.from < doc.length).map(problem => {
    const line = doc.lineAt(problem.from);
    return { file: "main.tex", line: line.number, column: problem.from - line.from + 1, endColumn: Math.min(problem.to, line.to) - line.from + 1, kind: problem.warning ? "warning" as const : "error" as const, text: problem.message };
  });
}
/** The state field that holds main.tex's source and build problems. */
export const texProblemExtensions: Extension = [texProblems];

/** Build errors only mark a token when TeX supplied one and it occurs on the reported line. */
export function locateBuildProblem(text: string, issue: BuildDiagnostic): TexProblem | null {
  if (!issue.line || !issue.token || !/^(?:\.\/)?main\.tex$/.test(issue.file ?? "")) return null;
  const lines = text.split("\n");
  if (issue.line < 1 || issue.line > lines.length) return null;
  const line = lines[issue.line - 1];
  const index = line.lastIndexOf(issue.token);
  if (index < 0) return null;
  const from = lines.slice(0, issue.line - 1).reduce((sum, part) => sum + part.length + 1, 0) + index;
  return { from, to: from + issue.token.length, message: issue.message };
}

function diagnosticMinimap(): Extension {
  return showMinimap.compute([texProblems], state => {
    const problems = state.field(texProblems);
    const color = getComputedStyle(document.body).getPropertyValue("--error").trim();
    const gutter: Record<number, string> = {};
    for (const problem of [...problems.source, ...problems.build]) gutter[state.doc.lineAt(problem.from).number] = color;
    return { create: () => ({ dom: document.createElement("div") }), displayText: "blocks", showOverlay: "always", gutters: [gutter] };
  });
}

// =====================================================================================================================
// RESULT                                                                                    @anchor latex-editor.result
// The editor main.ts drives: its options and the LatexEditor class.
// =====================================================================================================================
/** What main.ts gives a LatexEditor: where it goes, the Find bar, its settings and the handlers it calls. */
export interface LatexEditorOptions {
  parent: HTMLElement;
  findBar: FindBar;
  /** Accelerators the menus own; the editor drops its default bindings for them (CodeMirror binds Mod-i, for one). */
  reservedKeys: readonly string[];
  settings: EditorSettings;
  onChange(text: string): void;
  onCommandInputSource?(action: "begin" | "restore"): boolean;
  onCommandInputContext?(active: boolean): void;
  /** The cursor or selection moved, or the text changed. */
  onSelection?(): void;
  /** ⌘-click (Ctrl-click) at `offset`; true when it opened something. */
  onCodeClick?(offset: number): boolean;
  /** The menu a right-click opens where no misspelled word offers its own (`workspaceMenu`). */
  contextMenu?(): MenuEntry[];
  /** Further extensions of every report's state. */
  extensions?: readonly Extension[];
}

/** The center LaTeX editor. Each project keeps its own state, so switching tabs keeps its text, selection and undo history. */
export class LatexEditor {
  readonly view: EditorView;
  private settings: EditorSettings;
  private readonly commandInput: CommandLanguageSession;
  private readonly reportCommandInputContext: (active: boolean) => void;
  private readonly finder: FindController;
  private projectFiles: readonly string[] = [];
  private sourceTimer: number | undefined;
  private mathTimer: number | undefined;
  private mathPopup: HTMLElement | undefined;
  /** LabForge's own options; the shared ones are the shell's (latexPreferences). */
  readonly compartments = { minimap: new Compartment(), summaries: new Compartment(), outline: new Compartment() };
  /** The Inspector's Outline part's extension (the shell makes a new one each time it draws the Inspector). */
  private outline: Extension = [];
  private readonly extensions: Extension[];

  constructor(options: LatexEditorOptions) {
    this.settings = { ...editorDefaults, ...options.settings };
    this.commandInput = new CommandLanguageSession(options.onCommandInputSource ?? (() => false));
    this.reportCommandInputContext = options.onCommandInputContext ?? (() => {});
    this.finder = new FindController(() => this.view, options.findBar);
    this.extensions = [
      // The shared editor's base: line numbers, the current line while nothing is selected, history, selection, brackets, Tab to the next stop.
      codeEditorSetup({ reservedKeys: options.reservedKeys, activeLine: "no-selection", tab: "spaces" }),
      // Room below the last line, so folding or unfolding keeps the line you clicked where it was instead of re-clamping the scroll.
      scrollPastEnd(),
      // The fold gutter and folding are the shell's (Settings › Editor › Folding); LabForge says where a LaTeX block ends.
      foldService.of((state, lineStart) => latexFoldRange(state, lineStart)),
      latexPreferences(true),
      // The cursor always blinks at CodeMirror's 1.2 s rate; the smooth option only changes the timing function in app.css.
      EditorState.allowMultipleSelections.of(true),
      // Option-click adds a cursor and Shift-Option-drag selects a column, as in VS Code.
      EditorView.clickAddsSelectionRange.of(event => event.altKey && !event.shiftKey),
      rectangularSelection({ eventFilter: event => event.altKey && event.shiftKey }),
      latexLanguage,
      syntaxHighlighting(latexHighlight),
      commandHover,
      texProblemExtensions,
      editorCompletion(latexCompletions),
      ...this.finder.extensions(),
      Prec.highest(keymap.of([
        { key: "Tab", run: acceptCompletion },
        { key: "Mod-d", run: selectNextOccurrence, preventDefault: true },
        { key: "Mod-Shift-l", run: selectSelectionMatches, preventDefault: true },
        { key: "Ctrl-j", run: joinLines, preventDefault: true },
        { key: "Mod-Shift-\\", run: matchEnvironment },
        { key: "Enter", run: view => this.settings.closeBrackets && completionStatus(view.state) !== "active" && (closeEnvironment(view) || explodeBrackets(view)) },
      ])),
      keymap.of(withoutKeys(foldKeymap, options.reservedKeys)),
      ...(Object.entries(this.optionContents()) as [keyof LatexEditor["compartments"], Extension][]).map(([key, content]) => this.compartments[key].of(content)),
      ...(options.extensions ?? []),
      EditorView.contentAttributes.of({ "aria-label": "LaTeX source editor", autocapitalize: "off", autocorrect: "off" }),
      EditorView.domEventHandlers({
        contextmenu: event => {
          const entries = options.contextMenu?.() ?? [];
          if (!entries.length) return false;
          event.preventDefault();
          showContextMenu(event.clientX, event.clientY, entries);
          return true;
        },
        // Files dropped from the system are not pasted as text: the window opens the reports among them.
        drop: event => !!event.dataTransfer && Array.from(event.dataTransfer.types).includes("Files"),
        focus: () => { this.reportCommandInputContext(this.settings.commandLanguage); this.scheduleMathPreview(); return false; },
        keydown: event => {
          if (this.settings.commandLanguage && /^(?:Escape|Tab|Enter|Backspace|Delete|Arrow(?:Left|Right|Up|Down)|Home|End|PageUp|PageDown)$/.test(event.key)) this.commandInput.stop();
          return false;
        },
        blur: () => { this.commandInput.stop(); this.reportCommandInputContext(false); this.hideMathPreview(); return false; },
        mousedown: event => {
          this.commandInput.stop();
          // ⌘-click (Ctrl-click) follows a reference, file name or citation; Option-click still adds a cursor.
          if (event.button !== 0 || !(event.metaKey || event.ctrlKey) || event.altKey || !options.onCodeClick) return false;
          const offset = this.view.posAtCoords({ x: event.clientX, y: event.clientY });
          if (offset === null || !options.onCodeClick(offset)) return false;
          event.preventDefault();
          return true;
        },
        paste: () => { this.commandInput.stop(); return false; },
      }),
      // CodeMirror's own words in the Go to line dialog, in sentence case.
      EditorState.phrases.of({ "go": "Go", "close": "Close" }),
      EditorView.updateListener.of(update => {
        if (this.settings.commandLanguage && update.docChanged) {
          const typed = update.transactions.filter(tr => tr.isUserEvent("input.type"));
          if (typed.length) for (const transaction of typed) transaction.changes.iterChanges((_fromA, _toA, _fromB, _toB, inserted) => this.commandInput.typed(inserted.toString()));
          else this.commandInput.stop();
        } else if (update.selectionSet && !update.docChanged) this.commandInput.stop();
        if (update.docChanged) { options.onChange(update.state.doc.toString()); this.scheduleSourceCheck(); }
        if (update.docChanged || update.selectionSet) options.onSelection?.();
        if (update.docChanged || update.selectionSet) this.scheduleMathPreview();
      }),
    ];
    this.view = new EditorView({ parent: options.parent, state: this.createState("") });
    this.view.scrollDOM.addEventListener("scroll", () => this.scheduleMathPreview(), { passive: true });
    window.addEventListener("blur", () => { this.commandInput.stop(); this.reportCommandInputContext(false); this.hideMathPreview(); });
    window.addEventListener("resize", () => this.hideMathPreview());
    window.addEventListener("focus", () => this.reportCommandInputContext(this.settings.commandLanguage && this.view.hasFocus));
    this.scheduleSourceCheck();
  }

  /** What each option compartment holds for the current settings. */
  private optionContents(): Record<keyof LatexEditor["compartments"], Extension> {
    return { minimap: this.settings.minimap ? diagnosticMinimap() : [], summaries: this.settings.summaries ? codeSummaries : [], outline: this.outline };
  }

  /** Use the Outline part's extension in every report's state; false when it is the one already in use. */
  setOutline(extension: Extension): boolean {
    if (extension === this.outline) return false;
    this.outline = extension;
    this.view.dispatch({ effects: this.compartments.outline.reconfigure(extension) });
    return true;
  }

  /** Apply new settings to the visible state. */
  configure(settings: EditorSettings): void {
    this.settings = { ...settings };
    if (!settings.commandLanguage) this.commandInput.stop();
    if (settings.mathPreview) this.scheduleMathPreview(); else this.hideMathPreview();
    // A menu or Terminal toggle can change this while the editor already has focus.
    this.reportCommandInputContext(this.settings.commandLanguage && this.view.hasFocus);
    this.reconfigure();
  }

  private reconfigure(): void {
    const contents = this.optionContents();
    this.view.dispatch({ effects: (Object.keys(this.compartments) as (keyof typeof contents)[]).map(key => this.compartments[key].reconfigure(contents[key])) });
  }

  /** A fresh state for a project's text, with an empty undo history. */
  createState(text: string): EditorState {
    return EditorState.create({ doc: text, extensions: this.extensions });
  }

  /** Show a project's state with the current settings applied. */
  setState(state: EditorState): void {
    this.commandInput.stop();
    this.hideMathPreview();
    this.view.setState(state);
    this.reconfigure();
    this.scheduleSourceCheck();
  }

  /** Show the source and build problems the state holds with the shell's diagnostics. */
  private drawProblems(): void {
    const { source, build } = this.view.state.field(texProblems);
    showProblems(this.view, sourceProblems(this.view.state.doc, [...source, ...build]));
  }

  /** Schedule one source scan after editing pauses. An explicit build is never started here. */
  private scheduleSourceCheck(): void {
    if (this.sourceTimer !== undefined) clearTimeout(this.sourceTimer);
    const doc = this.view.state.doc;
    this.sourceTimer = window.setTimeout(() => {
      this.sourceTimer = undefined;
      if (this.view.state.doc !== doc) return;
      const problems = problemsOf(doc.toString(), this.projectFiles);
      if (this.view.state.doc === doc) { this.view.dispatch({ effects: setSourceProblems.of(problems) }); this.drawProblems(); }
    }, SOURCE_CHECK_DELAY_MS);
  }

  /** Render just the expression at the cursor after typing pauses. This never runs TeX or builds a PDF. */
  private scheduleMathPreview(): void {
    this.hideMathPreview();
    if (!this.settings.mathPreview) return;
    this.mathTimer = window.setTimeout(() => { this.mathTimer = undefined; this.showMathPreview(); }, MATH_PREVIEW_DELAY_MS);
  }

  private hideMathPreview(): void {
    if (this.mathTimer !== undefined) clearTimeout(this.mathTimer);
    this.mathTimer = undefined;
    this.mathPopup?.remove();
    this.mathPopup = undefined;
  }

  private showMathPreview(): void {
    if (!this.settings.mathPreview || !this.view.hasFocus || !this.view.state.selection.main.empty) return;
    const cursor = this.view.state.selection.main.head;
    const doc = this.view.state.doc;
    const from = Math.max(0, cursor - MATH_SCAN_CHARS), to = Math.min(doc.length, cursor + MATH_SCAN_CHARS);
    const range = mathAtCursor(this.view.state.sliceDoc(from, to), cursor - from);
    if (!range?.tex.trim()) return;
    const coordinates = this.view.coordsAtPos(cursor), bounds = this.view.scrollDOM.getBoundingClientRect();
    if (!coordinates || coordinates.bottom < bounds.top || coordinates.top > bounds.bottom) return;
    const popup = createSurface(document, "math-preview", "panel");
    popup.addEventListener("mousedown", event => event.preventDefault());
    popup.setAttribute("role", "status");
    popup.setAttribute("aria-label", "Math preview");
    const label = document.createElement("div"); label.className = "math-preview-label"; label.textContent = "Math preview";
    const content = document.createElement("div"); content.className = "math-preview-content";
    popup.append(label, content);
    try {
      katex.render(range.tex, content, { displayMode: true, output: "mathml", throwOnError: true, trust: false, strict: "ignore", maxExpand: 100 });
    } catch (error) {
      const command = /Undefined control sequence: (\\[a-zA-Z]+)/.exec(String(error))?.[1];
      if (!command) return; // An unfinished expression is expected while typing.
      content.textContent = `Quick preview cannot render ${command}. Build PDF for the full result.`;
      content.classList.add("math-preview-unavailable");
    }
    document.body.append(popup);
    popup.style.maxWidth = `${Math.max(MATH_PREVIEW_MIN_WIDTH_PX, Math.min(tokenPx("--editor-card-width"), bounds.width - 2 * MATH_PREVIEW_MARGIN_PX))}px`;
    const width = popup.offsetWidth, height = popup.offsetHeight;
    let left = coordinates.right + MATH_PREVIEW_SIDE_GAP_PX, top = coordinates.top;
    if (left + width > bounds.right - MATH_PREVIEW_MARGIN_PX) left = coordinates.left - width - MATH_PREVIEW_SIDE_GAP_PX;
    if (left < bounds.left + MATH_PREVIEW_MARGIN_PX) { left = bounds.left + MATH_PREVIEW_MARGIN_PX; top = coordinates.bottom + MATH_PREVIEW_LINE_GAP_PX; }
    if (top + height > window.innerHeight - MATH_PREVIEW_MARGIN_PX) top = Math.max(MATH_PREVIEW_MARGIN_PX, coordinates.top - height - MATH_PREVIEW_LINE_GAP_PX);
    popup.style.left = `${Math.max(MATH_PREVIEW_MARGIN_PX, left)}px`;
    popup.style.top = `${Math.max(MATH_PREVIEW_MARGIN_PX, top)}px`;
    this.mathPopup = popup;
  }

  setProjectFiles(files: readonly string[]): void { this.projectFiles = files; setProjectFileNames(files); this.scheduleSourceCheck(); }
  setBuildDiagnostics(issues: readonly BuildDiagnostic[]): void {
    const text = this.view.state.doc.toString();
    this.view.dispatch({ effects: setBuildProblems.of(issues.map(issue => locateBuildProblem(text, issue)).filter((item): item is TexProblem => !!item)) });
    this.drawProblems();
  }
  selectProblem(problem: TexProblem): void {
    this.view.dispatch({ selection: { anchor: problem.from, head: problem.to }, scrollIntoView: true });
    this.view.focus();
  }
  refreshDiagnosticColors(): void { if (this.settings.minimap) this.view.dispatch({ effects: this.compartments.minimap.reconfigure(diagnosticMinimap()) }); }

  /** Put the cursor where a new report is written: two lines below `\begin{document}`, or at the end when there is none. */
  goToWriting(): void {
    const doc = this.view.state.doc;
    const found = /^\\begin\{document\}/m.exec(doc.toString());
    const line = found ? Math.min(doc.lineAt(found.index).number + 2, doc.lines) : doc.lines;
    this.view.dispatch({ selection: { anchor: doc.line(line).from }, scrollIntoView: true });
  }

  get state(): EditorState { return this.view.state; }
  get text(): string { return this.view.state.doc.toString(); }
  get hasFocus(): boolean { return this.view.hasFocus; }
  focus(): void { this.view.focus(); }
  /** Select the whole document, also the lines CodeMirror has not drawn. */
  selectAll(): void { this.view.focus(); selectAll(this.view); }
  /** Replace the whole text as one undoable edit, keeping the cursor at its offset or at the end. */
  replaceAll(text: string): void {
    const head = Math.min(this.view.state.selection.main.head, text.length);
    this.view.dispatch({ changes: { from: 0, to: this.view.state.doc.length, insert: text }, selection: { anchor: head } });
  }
  /** Put text at the cursor, replacing the selection, as one undoable edit, and focus the editor with the cursor after it. */
  insertAtCursor(text: string): void {
    const { from, to } = this.view.state.selection.main;
    this.view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, scrollIntoView: true, userEvent: "input" });
    this.view.focus();
  }
  /** Write a framework command at the cursor from the toolbar. `{}` and `[]` are cursor stops; a selection goes inside the first `{}`. */
  insertCommand(snippet: string): void {
    const { from, to } = this.view.state.selection.main;
    const selected = this.view.state.sliceDoc(from, to);
    const brace = snippet.indexOf("{}");
    let text = `\\${snippet}`, cursor: number;
    if (selected && brace >= 0) { text = `\\${snippet.slice(0, brace + 1)}${selected}${snippet.slice(brace + 1)}`; cursor = from + text.length; }
    else {
      const stops = [snippet.indexOf("{"), snippet.indexOf("[")].filter(index => index >= 0);
      cursor = stops.length ? from + Math.min(...stops) + 2 : from + text.length;
    }
    this.view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: cursor }, scrollIntoView: true, userEvent: "input" });
    this.view.focus();
  }
  /** Make the text `next` as one undoable edit that changes only what differs, so the cursor and folds elsewhere stay. `cursor` is where the cursor goes, in `next`. */
  applyText(next: string, cursor?: number): void {
    const current = this.view.state.doc.toString();
    let start = 0;
    while (start < current.length && start < next.length && current[start] === next[start]) start++;
    let end = 0;
    while (end < current.length - start && end < next.length - start && current[current.length - 1 - end] === next[next.length - 1 - end]) end++;
    this.view.dispatch({ changes: { from: start, to: current.length - end, insert: next.slice(start, next.length - end) },
      ...(cursor === undefined ? {} : { selection: { anchor: cursor } }), scrollIntoView: true, userEvent: "input" });
  }
  /** Replace a range as one undoable edit. */
  replace(from: number, to: number, insert: string): void { this.view.dispatch({ changes: { from, to, insert } }); }
  undo(): boolean { return undo(this.view); }
  redo(): boolean { return redo(this.view); }
  toggleComment(): boolean { return toggleComment(this.view); }
  sortLines(): boolean { return sortLines(this.view); }
  joinLines(): boolean { return joinLines(this.view); }
  trimWhitespace(): boolean { return trimTrailingWhitespace(this.view); }
  gotoLine(): boolean { return gotoLine(this.view); }
  foldAll(): boolean { return foldAll(this.view); }
  unfoldAll(): boolean { return unfoldAll(this.view); }

  /** Re-measure after the editor's font size or container changes. */
  refresh(): void { this.view.requestMeasure(); }

  /* Find and replace bar, shown as CodeMirror's search panel. */

  /** Open the bar; `replace` also shows the replace row. A single-line selection becomes the query. */
  openFind(replace: boolean): void { this.finder.openFind(replace); }
  findNext(): void { this.finder.findNext(); }
  findPrevious(): void { this.finder.findPrevious(); }
  closeFind(): void { this.finder.closeFind(); }
  /** True when the node is inside the Find bar. */
  inFind(node: Node | null): boolean { return this.finder.contains(node); }
}

