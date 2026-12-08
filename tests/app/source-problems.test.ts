// Licensed under the GNU General Public License v2 or later. See LICENSE.
// main.tex's problems as the shell's diagnostics take them.
import test from "node:test";
import assert from "node:assert/strict";
import { Text } from "@codemirror/state";
import { sourceProblems } from "../../source/app/latex-editor";

test("a problem becomes a diagnostic on its line, cut at the line's end", () => {
  const doc = Text.of(["\\begin{document}", "\\mysectin{x}", "end"]);
  const from = doc.line(2).from;
  assert.deepEqual(sourceProblems(doc, [{ from, to: from + 9, message: "Unknown." }]),
    [{ file: "main.tex", line: 2, column: 1, endColumn: 10, kind: "error", text: "Unknown." }]);
  assert.equal(sourceProblems(doc, [{ from, to: doc.length + 5, message: "Open." }])[0].endColumn, doc.line(2).length + 1);
  assert.deepEqual(sourceProblems(doc, [{ from, to: from, message: "Empty." }]), []);
});
