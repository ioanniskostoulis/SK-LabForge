// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The inspector's Outline: the report's headings for the shell's editorOutline, which numbers them by level, marks the
// heading the caret is under and moves the caret to a heading on a click.
import type { EditorState } from "@codemirror/state";
import type { EditorHeading } from "forge-shell/app/editor-outline";
import { indexSource, type IndexEntry, type SourceIndex } from "./source-index";

/** The entry the cursor is in, or the last one before it. */
export function currentEntry(index: SourceIndex, offset: number): IndexEntry | undefined {
  let found: IndexEntry | undefined;
  for (const entry of index.entries) if (entry.from <= offset) found = entry; else break;
  return found;
}

/** The headings of main.tex (`\mysection`, `\mysubsection`, `\mysubsubsection`); the outline numbers them itself. */
export function latexHeadings(text: string): EditorHeading[] {
  return indexSource(text).entries.filter(entry => entry.kind === "section")
    .map(entry => ({ title: entry.title, level: entry.level, from: entry.from }));
}

/** The same, read from an editor state; the last reading is kept until the text changes. */
let lastHeadings: { text: string; headings: EditorHeading[] } | null = null;
export function stateHeadings(state: EditorState): EditorHeading[] {
  const text = state.doc.toString();
  if (lastHeadings?.text !== text) lastHeadings = { text, headings: latexHeadings(text) };
  return lastHeadings.headings;
}
