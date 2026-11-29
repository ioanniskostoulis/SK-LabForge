// Licensed under the GNU General Public License v2 or later. See LICENSE.
import test from "node:test";
import assert from "node:assert/strict";
import { EditorSelection, EditorState, type StateCommand } from "@codemirror/state";
import { matchEnvironment } from "../../source/app/editor-commands";

function run(command: StateCommand, doc: string, anchor: number, head = anchor) {
  let state = EditorState.create({ doc, selection: EditorSelection.single(anchor, head) });
  const done = command({ state, dispatch: transaction => { state = transaction.state; } });
  return { done, doc: state.doc.toString(), head: state.selection.main.head };
}

test("match environment jumps between begin and end, counting nested ones", () => {
  const doc = "\\begin{itemize}\n\\begin{itemize}\nx\n\\end{itemize}\n\\end{itemize}\n";
  const outerEnd = doc.lastIndexOf("\\end{itemize}");
  assert.equal(run(matchEnvironment, doc, 3).head, outerEnd + "\\end{itemize}".length);
  assert.equal(run(matchEnvironment, doc, outerEnd + 2).head, 0);
  assert.equal(run(matchEnvironment, "plain text", 2).done, false);
});
