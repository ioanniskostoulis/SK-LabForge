// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The inspector's Outline: the report's headings for the shell's editorOutline, which counts those without a number of
// their own by level, marks the heading the caret is under and moves the caret to a heading on a click.
import type { EditorState } from "@codemirror/state";
import type { EditorHeading } from "forge-shell/app/editor-outline";
import { readClassOptions } from "./document-class";
import { indexSource, type IndexEntry, type SourceIndex } from "./source-index";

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
  const reportClass = readClassOptions(text) !== null;
  let appendix = false;
  return indexSource(text).entries.filter(entry => entry.kind === "section").map(entry => {
    const heading: EditorHeading = { title: entry.title, level: entry.level, from: entry.from };
    if (/^\\[a-z]+\*/i.test(text.slice(entry.from, entry.to))) return { ...heading, number: "" };
    if (/^\D/.test(entry.number)) appendix = true;
    // Under an appendix only \paragraph is without a number in the index, as in the PDF.
    if (!appendix || entry.level < 1) return heading;
    const [letter, ...rest] = entry.number.split(".");
    return { ...heading, number: [letter, ...rest.map(part => reportClass && Number(part) < 40 ? roman(Number(part)) : part)].join(".") };
  });
}

/** The same, read from an editor state; the last reading is kept until the text changes. */
let lastHeadings: { text: string; headings: EditorHeading[] } | null = null;
export function stateHeadings(state: EditorState): EditorHeading[] {
  const text = state.doc.toString();
  if (lastHeadings?.text !== text) lastHeadings = { text, headings: latexHeadings(text) };
  return lastHeadings.headings;
}
