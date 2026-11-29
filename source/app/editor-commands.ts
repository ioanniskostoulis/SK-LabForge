// Licensed under the GNU General Public License v2 or later. See LICENSE.
// Editing command beyond the shell's shared editor: matching \begin and \end.
import { EditorSelection, type StateCommand } from "@codemirror/state";

const environment = /\\(begin|end)\{([^{}]*)\}/g;

/** Move the cursor from a `\begin{…}` to its `\end{…}` and back, counting nested environments of the same name. Does nothing when the line has neither. */
export const matchEnvironment: StateCommand = ({ state, dispatch }) => {
  const head = state.selection.main.head;
  const line = state.doc.lineAt(head);
  let found: { kind: string; name: string; from: number; to: number } | undefined;
  for (const match of line.text.matchAll(environment)) {
    const from = line.from + match.index!, to = from + match[0].length;
    if (!found || (head >= from && head <= to)) found = { kind: match[1], name: match[2], from, to };
    if (head <= to) break;
  }
  if (!found) return false;
  const text = state.doc.toString();
  const forward = found.kind === "begin";
  const marks = [...text.matchAll(environment)].filter(match => match[2] === found!.name).map(match => ({ kind: match[1], from: match.index!, to: match.index! + match[0].length }));
  const start = marks.findIndex(mark => mark.from === found!.from);
  let depth = 0;
  for (let index = start; index >= 0 && index < marks.length; index += forward ? 1 : -1) {
    depth += (marks[index].kind === "begin") === forward ? 1 : -1;
    if (!depth) {
      const mark = marks[index];
      dispatch(state.update({ selection: EditorSelection.cursor(forward ? mark.to : mark.from), scrollIntoView: true, userEvent: "select" }));
      return true;
    }
  }
  return false;
};
