// Licensed under the GNU General Public License v2 or later. See LICENSE.
import test from "node:test";
import assert from "node:assert/strict";
import { setFormats } from "forge-shell/app/formats";
import { countLabel, countSource, countText, includedFiles, insightsScope, readerText, reportInsights } from "../../source/app/insights";

const body = (text: string) => readerText(`\\documentclass{article}\n\\title{Not counted}\n\\begin{document}\n${text}\n\\end{document}\nAfter the end`);

test("the text leaves out commands, math, comments, labels, citations and code", () => {
  assert.equal(body("The yield % a note\nwas \\textbf{high} \\cite{key}, see Figure~\\ref{fig:a}."), "The yield was high, see Figure.");
  assert.equal(body("Energy $E = mc^2$ is\n\\begin{align} a &= b \\end{align}\nkept."), "Energy is kept.");
  assert.equal(body("A \\verb|code| B \\begin{verbatim}more code\\end{verbatim} C"), "A B C");
  assert.equal(body("\\vspace{2cm}\\setlength{\\parindent}{0pt}Text \\textcolor{red}{red} \\href{https://a.b}{link}\\index{link}."), "Text red link.");
  assert.equal(body("One\\\\[2mm]two \\LaTeX{} and 5\\,\\% of \\'etude"), "One two LaTeX and 5 % of etude");
});

test("formatting inside a word keeps it one word, and a block ends the word before it", () => {
  assert.equal(body("un\\emph{believ}able H\\textsubscript{2}O"), "unbelievable H2O");
  assert.equal(body("word\\footnote{A note.} next\\par last"), "word A note. next last");
});

test("headings, captions and list items count, and table cells and drawings do not", () => {
  assert.equal(body("\\mysection[label=intro]{Introduction}\n\\myfigure[caption={Mass, time.}, subcaption={{Before}, {After}}, width=0.5]{a.png, b.png}\nEnd"), "Introduction Mass, time. Before, After End");
  assert.equal(body("\\begin{table}[ht]\\caption[Short]{Long caption}\\begin{tabular}{ll}a & b \\\\ c & d\\end{tabular}\\end{table} End"), "Long caption End");
  assert.equal(body("\\begin{itemize}\\item[First] one\\item two\\end{itemize}"), "First one two");
  assert.equal(body("\\begin{minipage}{0.5\\textwidth}Inside\\end{minipage} \\begin{tikzpicture}\\draw (0,0) node {x};\\end{tikzpicture}Out"), "Inside Out");
});

test("words and characters count in Greek and English", () => {
  assert.deepEqual(countText("Η απόδοση ήταν 2.5 %, well-known."), { words: 5, characters: 33, withoutSpaces: 28 });
  assert.deepEqual(countText("έ"), { words: 1, characters: 1, withoutSpaces: 1 });
  assert.deepEqual(countText(""), { words: 0, characters: 0, withoutSpaces: 0 });
  assert.equal(countText("one—two – three").words, 3);
  assert.deepEqual(countSource("\\section{A b}\n% c"), { words: 4, characters: 17, withoutSpaces: 14 });
});

test("a report counts each included file once, with the ones it includes, and names the missing ones", async () => {
  const files: Record<string, string> = { "chapters/one.tex": "Two words \\input{chapters/two}", "chapters/two.tex": "three \\input{chapters/one}" };
  const main = "\\begin{document}Main \\input{./chapters/one} % \\input{no}\n\\include{gone}\\end{document}";
  assert.deepEqual(includedFiles(main), ["chapters/one.tex", "gone.tex"]);
  const insights = await reportInsights(main, "", async path => { if (!(path in files)) throw new Error("missing"); return files[path]; });
  assert.equal(insights.text.words, 4);
  assert.deepEqual([insights.files, insights.missing, insights.selection], [["main.tex", "chapters/one.tex", "chapters/two.tex"], ["gone.tex"], null]);
  assert.equal(insightsScope(insights), "Counted main.tex and 2 included files. Not found: gone.tex.");
  assert.equal((await reportInsights(main, "\\textbf{Two} words", async () => "")).selection?.words, 2);
});

test("a count is written in the chosen number format", () => {
  assert.equal(countLabel(12345), "12345");
  try { setFormats({ numbers: "point-comma" }); assert.equal(countLabel(12345), "12.345"); } finally { setFormats({ numbers: "point" }); }
});
