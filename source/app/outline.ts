// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The inspector's Outline: the report's headings for the shell's editorOutline, which counts those without a number of
// their own by level, marks the heading the caret is under and moves the caret to a heading on a click.
import type { EditorState } from "@codemirror/state";
import type { EditorHeading } from "forge-shell/app/editor-outline";
import { readClassOptions } from "./document-class";
import { blankComments, groupEnd, indexSource, plainText, readOptionItems, type IndexEntry, type SourceIndex } from "./source-index";

/** The entry the cursor is in, or the last one before it. */
export function currentEntry(index: SourceIndex, offset: number): IndexEntry | undefined {
  let found: IndexEntry | undefined;
  for (const entry of index.entries) if (entry.from <= offset) found = entry; else break;
  return found;
}

const roman = (value: number): string => ["", "X", "XX", "XXX"][Math.floor(value / 10)] + ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"][value % 10];

/**
 * The headings of main.tex: the report's own, the appendices and the standard `\section` family. A starred heading has an
 * empty number and one in an appendix the number the PDF prints: A, then A.I with the LabForge class and A.1 in plain
 * LaTeX. The rest have none, and the shell counts them by level.
 */
export function latexHeadings(text: string): EditorHeading[] {
  const options = readClassOptions(text), reportClass = options !== null;
  const entries = indexSource(text).entries;
  let appendix = false;
  const headings = entries.filter(entry => entry.kind === "section").map(entry => {
    const heading: EditorHeading = { title: entry.title, level: entry.level, from: entry.from };
    if (/^\\[a-z]+\*/i.test(text.slice(entry.from, entry.to))) return { ...heading, number: "" };
    if (/^\D/.test(entry.number)) appendix = true;
    // Under an appendix only \paragraph is without a number in the index, as in the PDF.
    if (!appendix || entry.level < 1) return heading;
    const [letter, ...rest] = entry.number.split(".");
    return { ...heading, number: [letter, ...rest.map(part => reportClass && Number(part) < 40 ? roman(Number(part)) : part)].join(".") };
  });
  if (!options?.bibliography) return headings;
  const bibliography = bibliographyHeadings(text, options.language, entries);
  return bibliography.length ? [...headings, ...bibliography].sort((a, b) => a.from - b.from) : headings;
}

const capitals = (title: string): boolean => title.toUpperCase() === title && title.toLowerCase() !== title;
/** Upper case as the class writes it in Greek: without accents. */
const upper = (title: string): string => title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().normalize("NFC");

/**
 * The bibliography's heading where `\mybibliography` or `\printbibliography` is written, with no number wherever it is,
 * as the PDF prints it: `title=` or References (Βιβλιογραφία), in capitals when the last `\mysection` before it is.
 * `heading=none` prints no heading, so it is not listed.
 */
function bibliographyHeadings(text: string, language: string, entries: IndexEntry[]): EditorHeading[] {
  const code = blankComments(text), headings: EditorHeading[] = [], body = Math.max(0, code.search(/\\begin\s*\{document\}/));
  for (const match of code.matchAll(/\\(?:mybibliography|printbibliography)(?![a-zA-Z])\*?/g)) {
    if (match.index < body) continue;
    let at = match.index + match[0].length;
    while (/[ \t]/.test(code[at] ?? "")) at++;
    const end = code[at] === "[" ? groupEnd(code, at) : -1;
    const items = end > 0 ? readOptionItems(code, { from: at + 1, to: end - 1 }) : [];
    if (items.some(item => item.key === "heading" && item.value === "none")) continue;
    const title = items.find(item => item.key === "title")?.value;
    let heading = title === undefined ? (language === "english" ? "References" : "Βιβλιογραφία") : plainText(title);
    const section = entries.filter(entry => entry.command === "mysection" && entry.from < match.index).at(-1);
    if (title === undefined && section && capitals(section.title)) heading = upper(heading);
    if (heading) headings.push({ title: heading, level: 1, from: match.index, number: "" });
  }
  return headings;
}

/** The same, read from an editor state; the last reading is kept until the text changes. */
let lastHeadings: { text: string; headings: EditorHeading[] } | null = null;
export function stateHeadings(state: EditorState): EditorHeading[] {
  const text = state.doc.toString();
  if (lastHeadings?.text !== text) lastHeadings = { text, headings: latexHeadings(text) };
  return lastHeadings.headings;
}
