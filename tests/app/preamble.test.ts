// Licensed under the GNU General Public License v2 or later. See LICENSE.
import test from "node:test";
import assert from "node:assert/strict";
import { addToPreamble, preambleRange, preambleText, setupKey, withPlotColors } from "../../source/engine/preamble";

const rule = "% ============================================================";
const main = (preamble: string) => `\\documentclass[preset=default]{labforge}\n${preamble}\n${rule}\n% Main writing section\n${rule}\n\n\\begin{document}\ntext\n\\end{document}\n`;

test("the preamble is what lies between the class line and the main writing section", () => {
  const text = main("\n\\labforgesetup{margin = 2cm}\n");
  assert.equal(preambleText(text), "\n\n\\labforgesetup{margin = 2cm}\n\n");
  const range = preambleRange(text)!;
  assert.equal(text.slice(range.to, range.to + rule.length), rule);
  // Without the marker it ends before \begin{document}.
  const plain = "\\documentclass{labforge}\n\\newcommand{\\a}{b}\n\\begin{document}\nx\n\\end{document}\n";
  assert.equal(preambleText(plain), "\n\\newcommand{\\a}{b}\n");
  assert.equal(preambleRange("no class line"), null);
  assert.equal(preambleRange("% \\documentclass{labforge}\n"), null);
});

test("a block is added at the end of the preamble, set off by a blank line each side", () => {
  const added = addToPreamble(main("\n\\labforgesetup{margin = 2cm}\n"), "\\newcommand{\\a}{b}")!;
  assert.equal(added.text, main("\n\\labforgesetup{margin = 2cm}\n\n\\newcommand{\\a}{b}\n"));
  assert.equal(added.text.slice(added.at, added.at + 8), "\\newcomm");
  const again = addToPreamble(added.text, "% A note.\n\\newcommand{\\c}{d}\n")!;
  assert.ok(again.text.includes("\\newcommand{\\a}{b}\n\n% A note.\n\\newcommand{\\c}{d}\n\n" + rule));
  assert.equal(addToPreamble("no class line", "x"), null);
});

test("a setup key is changed where it is written, else added to the last \\labforgesetup", () => {
  // Written already: only its value changes, in the last block that has it.
  const both = main("\n\\labforgesetup{plot-colors = black}\n\\labforgesetup{margin = 2cm, plot-colors = color}\n");
  assert.match(setupKey(both, "plot-colors", "okabe-ito")!, /\{plot-colors = black\}\n\\labforgesetup\{margin = 2cm, plot-colors = okabe-ito\}/);
  // Not written: it joins the last block on one line, and no second \labforgesetup appears.
  const one = setupKey(main("\n\\labforgesetup{margin = 2cm}\n\\labforgesetup{spacing = 1.2}\n"), "plot-colors", "color")!;
  assert.match(one, /\\labforgesetup\{spacing = 1\.2, plot-colors = color\}/);
  assert.equal(one.match(/\\labforgesetup/g)?.length, 2);
  // One key per line: a new line, indented like the others, trailing comma kept.
  const lines = main("\n\\labforgesetup{\n  margin = 2cm,\n  spacing = 1.2,\n}\n");
  assert.match(setupKey(lines, "plot-colors", "color")!, /\{\n {2}margin = 2cm,\n {2}spacing = 1\.2,\n {2}plot-colors = color,\n\}/);
  // A commented block or key is not read; with no \labforgesetup a new line is added.
  const commented = main("\n% \\labforgesetup{plot-colors = black}\n");
  assert.match(setupKey(commented, "plot-colors", "color")!, /% \\labforgesetup\{plot-colors = black\}\n\n\\labforgesetup\{plot-colors = color\}/);
  assert.match(setupKey(main("\n\\labforgesetup{margin = 2cm} % plot-colors = black\n"), "plot-colors", "color")!, /\{margin = 2cm, plot-colors = color\} % plot-colors = black/);
  // A new report's colours go the same way.
  assert.match(withPlotColors(main("\n\\labforgesetup{margin = 2cm}\n"), "color"), /\\labforgesetup\{margin = 2cm, plot-colors = color\}/);
});
