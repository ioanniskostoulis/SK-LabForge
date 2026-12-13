// Licensed under the GNU General Public License v2 or later. See LICENSE.
// Insights: the words and characters of a report, as a reader sees them and as they are typed. An estimate: what TeX
// writes itself (numbers of references, citations, the contents and the bibliography) is not in the source.
import { numberText } from "forge-shell/app/formats";
import { blankComments, readOptionItems } from "./source-index";
import { argumentKind, balancedEnd, readSource } from "./source-reader";

export interface TextCount { words: number; characters: number; withoutSpaces: number }
export interface Insights {
  /** The text a reader sees. */
  text: TextCount;
  /** Everything typed in the files. */
  source: TextCount;
  /** The selected text as a reader sees it, or null with no selection. */
  selection: TextCount | null;
  /** The files counted, main.tex first, and the included ones that could not be read. */
  files: string[];
  missing: string[];
}

/** Commands whose text goes on in the same word; any other command ends the word before it. */
const inlineCommands = new Set(["textbf", "textit", "textsl", "textsc", "texttt", "textrm", "textsf", "textup", "textmd", "textnormal", "emph", "underline", "uline", "text", "mbox", "hbox",
  "textsuperscript", "textsubscript", "textcolor", "colorbox", "enquote", "uppercase", "MakeUppercase", "lowercase", "MakeLowercase", "href", "hyperlink", "foreignlanguage", "c", "v", "u", "H", "k", "r", "d", "b", "i", "j"]);
/** Letters and names that are written as commands. */
const symbols: Record<string, string> = { LaTeX: "LaTeX", TeX: "TeX", XeLaTeX: "XeLaTeX", LuaLaTeX: "LuaLaTeX", ldots: "…", dots: "…", textellipsis: "…", textendash: "–", textemdash: "—", textbackslash: "\\",
  textasciitilde: "~", textdegree: "°", degree: "°", textmu: "μ", euro: "€", texteuro: "€", ss: "ß", o: "ø", O: "Ø", ae: "æ", AE: "Æ", oe: "œ", OE: "Œ", aa: "å", AA: "Å", l: "ł", L: "Ł" };
const all = Infinity;
/** Commands with arguments that do not print: how many `{…}` after the command are left out. */
const hiddenArguments: Record<string, number> = {
  vspace: all, hspace: all, setlength: all, addtolength: all, rule: all, setcounter: all, addtocounter: all, stepcounter: all, pagestyle: all, thispagestyle: all, pagenumbering: all, index: all, glossary: all,
  hypersetup: all, color: all, definecolor: all, bibliographystyle: all, hyphenation: all, linespread: all, fontsize: all, tikzset: all, tikz: all, pgfplotsset: all, captionsetup: all, geometry: all, addcontentsline: all,
  markboth: all, markright: all, phantom: all, hphantom: all, vphantom: all, selectlanguage: all, includepdf: all, lstinputlisting: all, lstset: all, todo: all, newcommand: all, renewcommand: all, providecommand: all,
  newenvironment: all, renewenvironment: all, DeclareSIUnit: all, qty: all, qtyrange: all, qtylist: all, numrange: all, SI: all,
  textcolor: 1, colorbox: 1, fcolorbox: 2, parbox: 1, raisebox: 1, scalebox: 1, rotatebox: 1, resizebox: 2, foreignlanguage: 1, hypertarget: 1, hyperlink: 1,
};
/** Environments left out whole: the cells of tables, drawings and a hand-written bibliography. */
const hiddenEnvironments = new Set(["tabular", "tabular*", "tabularx", "tabulary", "tblr", "longtable", "array", "tikzpicture", "axis", "thebibliography"]);
/** Environments that take `{…}` values after their name, and how many. */
const environmentArguments: Record<string, number> = { minipage: 1, multicols: 1, wrapfigure: 2, wraptable: 2, subfigure: 1, subtable: 1, adjustbox: 1, spacing: 1, list: 2 };
/** Options of LabForge's blocks that print as text. */
const captionKeys = new Set(["caption", "subcaption"]);

/** Where the options and the first `braces` groups written at `at` end. */
function groupsEnd(text: string, at: number, braces: number): number {
  for (;;) {
    if (text[at] === "*") at++;
    else if (text[at] === "[") at = balancedEnd(text, at, "[", "]");
    else if (text[at] === "{" && braces > 0) { at = balancedEnd(text, at, "{", "}"); braces--; }
    else return at;
  }
}
/** Where an environment whose body starts at `from` ends, counting the ones of the same name inside it. */
function environmentEnd(text: string, from: number, name: string): number {
  let depth = 1;
  const marks = new RegExp(`\\\\(begin|end)\\{${name.replace(/\*/g, "\\*")}\\}`, "g");
  marks.lastIndex = from;
  for (let mark = marks.exec(text); mark; mark = marks.exec(text)) if ((depth += mark[1] === "begin" ? 1 : -1) === 0) return mark.index;
  return text.length;
}
/** Where the text of a file starts: after `\begin{document}`, or at its start for an included file. */
function bodyStart(text: string): number {
  const document = /\\begin\{document\}/.exec(blankComments(text));
  return document ? document.index + document[0].length : 0;
}

/** The text of LaTeX source as a reader sees it, on one line: commands, math, comments, labels, citations, code and
 * table cells are left out; headings, captions, footnotes and list labels stay. */
export function readerText(source: string): string {
  let out = "", skip = bodyStart(source);
  const { regions } = readSource(source, skip);
  for (const region of regions) {
    if (region.to <= skip && region.to > region.from) continue;
    if (region.kind === "prose") { out += source.slice(Math.max(region.from, skip), region.to).replace(/[{}]/g, "").replace(/[~&]/g, " "); continue; }
    if (region.from < skip) continue;
    const name = region.name ?? "";
    if (region.kind === "argument") {
      const value = source.slice(region.from + 1, region.to - 1);
      if (name === "begin" && source[region.from] === "{") {
        out += " ";
        skip = hiddenEnvironments.has(value) ? environmentEnd(source, region.to, value) : groupsEnd(source, region.to, environmentArguments[value] ?? 0);
      }
      else if (source[region.from] === "[") {
        if (name === "item") out += `${readerText(value)} `;
        else for (const item of readOptionItems(source, { from: region.from + 1, to: region.to - 1 })) if (captionKeys.has(item.key)) out += ` ${readerText(item.value)} `;
      }
      continue;
    }
    if (region.kind !== "command") continue;
    if (!name) {
      const char = source[region.from + 1] ?? "";
      if (char === "\\") { out += " "; skip = groupsEnd(source, region.to, 0); }
      else if ("%&$#_{}".includes(char)) out += char;
      else if (/[\s,;:]/.test(char)) out += " ";
      continue;
    }
    if (name === "end" && source.startsWith("{document}", region.to)) break;
    if (Object.hasOwn(symbols, name)) {
      out += symbols[name];
      // TeX drops the spaces after a command's name.
      skip = region.to + /^[ \t]*/.exec(source.slice(region.to))![0].length;
      continue;
    }
    const kind = argumentKind(name);
    if (!inlineCommands.has(name) && kind !== "label" && kind !== "citation" && name !== "index") out += " ";
    if (Object.hasOwn(hiddenArguments, name)) skip = groupsEnd(source, region.to, hiddenArguments[name]);
  }
  return out.replace(/---/g, "—").replace(/--/g, "–").replace(/``/g, "“").replace(/''/g, "”").replace(/\s+/g, " ").replace(/ ([.,;:!?)])/g, "$1").trim();
}

const length = (text: string): number => [...text.normalize("NFC")].length;
/** Words are separated by spaces and long dashes, and hold a letter or a digit: `well-known` and `2.5` are one word each. */
export function countText(text: string): TextCount {
  return { words: text.split(/[\s—]+/).filter(word => /[\p{L}\p{N}]/u.test(word)).length, characters: length(text), withoutSpaces: length(text.replace(/\s/g, "")) };
}
/** Everything typed: a word is whatever stands between spaces. */
export function countSource(source: string): TextCount {
  return { words: source.split(/\s+/).filter(Boolean).length, characters: length(source), withoutSpaces: length(source.replace(/\s/g, "")) };
}
const add = (a: TextCount, b: TextCount): TextCount => ({ words: a.words + b.words, characters: a.characters + b.characters, withoutSpaces: a.withoutSpaces + b.withoutSpaces });

/** The files that the text of `source` takes in with \input and \include, as project paths. */
export function includedFiles(source: string): string[] {
  return readSource(source, bodyStart(source)).regions.filter(region => region.kind === "argument" && (region.name === "input" || region.name === "include") && source[region.from] === "{")
    .map(region => source.slice(region.from + 1, region.to - 1).trim().replace(/^\.\//, "")).filter(Boolean)
    .map(path => /\.[A-Za-z]+$/.test(path) ? path : `${path}.tex`);
}

/** Count main.tex and every file it includes, each once. `read` gives a file's current text, or rejects when it has none. */
export async function reportInsights(main: string, selected: string, read: (path: string) => Promise<string>): Promise<Insights> {
  const files = ["main.tex"], missing: string[] = [], seen = new Set(files);
  let text = countText(readerText(main)), source = countSource(main);
  const waiting = includedFiles(main);
  for (let path = waiting.shift(); path !== undefined; path = waiting.shift()) {
    if (seen.has(path)) continue;
    seen.add(path);
    let content: string;
    try { content = await read(path); } catch { missing.push(path); continue; }
    files.push(path);
    text = add(text, countText(readerText(content)));
    source = add(source, countSource(content));
    waiting.push(...includedFiles(content));
  }
  return { text, source, selection: selected.trim() ? countText(readerText(selected)) : null, files, missing };
}

/** The counts in the order they are shown. */
export const countRows: readonly [label: string, key: keyof TextCount][] = [["Words", "words"], ["Characters", "characters"], ["Characters without spaces", "withoutSpaces"]];
export const countLabel = (value: number): string => numberText(value);
/** What was counted, as one or two sentences. */
export function insightsScope({ files, missing }: Pick<Insights, "files" | "missing">): string {
  const included = files.length - 1;
  return `Counted ${included ? `main.tex and ${included} included ${included === 1 ? "file" : "files"}.` : "main.tex."}${missing.length ? ` Not found: ${missing.join(", ")}.` : ""}`;
}
