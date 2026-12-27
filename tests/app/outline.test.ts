// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The Outline's headings: the report's \mysection levels, at the start of their command.
import test from "node:test";
import assert from "node:assert/strict";
import { EditorState } from "@codemirror/state";
import { currentHeading } from "forge-shell/app/editor-outline";
import { outlineNumbers } from "forge-shell/app/outline-list";
import { latexHeadings, stateHeadings } from "../../source/app/outline";

const report = String.raw`\documentclass[language=english]{.labforge}
\begin{document}
\mysection{Theory}
Text.
\mysubsection{Beer-Lambert law}
\myfigure[caption=Setup]{setup.png}
% \mysection{Commented out}
\mysubsubsection{Absorbance}
\mysection{Results}
\end{document}
`;

test("the outline lists the headings with their levels, and leaves out blocks and comments", () => {
  const headings = latexHeadings(report);
  assert.deepEqual(headings.map(({ title, level }) => [title, level]), [["Theory", 1], ["Beer-Lambert law", 2], ["Absorbance", 3], ["Results", 1]]);
  for (const heading of headings) assert.ok(report.startsWith("\\my", heading.from), `${heading.title} starts at its command`);
  assert.deepEqual(latexHeadings("\\documentclass{.labforge}\n\\begin{document}\nText.\n\\end{document}\n"), []);
});

test("standard headings and appendices are listed with the report's own", () => {
  const text = String.raw`\documentclass[language=english]{.labforge}
\begin{document}
\section[Short]{Long title}
\subsection*{Plain}
\mysection{Results}
\myappendix{Raw data}
\mysubsection{Runs}
\titleformat{\section}{\bfseries}{}{0pt}{}
\end{document}`;
  assert.deepEqual(latexHeadings(text).map(({ title, level }) => [title, level]), [["Long title", 1], ["Plain", 2], ["Results", 1], ["Raw data", 1], ["Runs", 2]]);
  assert.deepEqual(latexHeadings("\\chapter{One}\n\\section{Two}\n\\partial{x}").map(({ title, level }) => [title, level]), [["One", 0], ["Two", 1]]);
});

test("starred headings have an empty number, appendices the number the PDF prints, and the rest are counted (OPEN-144)", () => {
  const numbers = (text: string) => latexHeadings(text).map(({ title, number }) => [title, number]);
  const report = (language: string) => String.raw`\documentclass[language=${language}]{.labforge}
\section*{Summary}
\mysection{Results}
\subsection*{Plain}
\myappendix{Raw data}
\mysubsection{Runs}
\mysubsubsection{First}
\mysubsubsection{Second}
\paragraph{Note}
\myappendix{Code}`;
  const english = report("english");
  assert.deepEqual(numbers(english), [["Summary", ""], ["Results", undefined], ["Plain", ""], ["Raw data", "A"], ["Runs", "A.I"], ["First", "A.I.I"], ["Second", "A.I.II"], ["Note", ""], ["Code", "B"]]);
  assert.deepEqual(outlineNumbers(latexHeadings(english)).slice(0, 3), ["", "1", ""], "the starred heading is left out of the count");
  assert.deepEqual(numbers(report("greek")).at(-1), ["Code", "Β"], "a Greek report has Greek letters");
  const plain = (body: string) => numbers(`\\documentclass{article}\n${body}`);
  assert.deepEqual(plain("\\section{One}\n\\appendix\n\\section{Two}\n\\subsection{Three}\n\\section*{Four}"), [["One", undefined], ["Two", "A"], ["Three", "A.1"], ["Four", ""]]);
  assert.deepEqual(plain("\\chapter{One}\n\\appendix\n\\chapter{Two}\n\\section{Three}"), [["One", undefined], ["Two", undefined], ["Three", undefined]], "the chapters are lettered, which the index does not count");
});

test("the bibliography is listed with no number where it is written, only when the bibliography option is on", () => {
  const listed = (options: string, body: string) => latexHeadings(`\\documentclass[${options}]{.labforge}\n\\begin{document}\n${body}\n\\end{document}`)
    .map(({ title, level, number }) => [title, level, number]);
  const body = "\\mysection{Results}\n\\mybibliography\n\\myappendix{Raw data}";
  assert.deepEqual(listed("language=english, bibliography", body), [["Results", 1, undefined], ["References", 1, ""], ["Raw data", 1, "A"]]);
  assert.deepEqual(outlineNumbers(latexHeadings(`\\documentclass[language=english, bibliography]{.labforge}\n\\begin{document}\n\\mysection{One}\n\\mybibliography\n\\mysection{Two}\n\\end{document}`)), ["1", "", "2"], "it is left out of the count");
  assert.deepEqual(listed("language=english", body).map(([title]) => title), ["Results", "Raw data"], "without the option it prints nothing");
  assert.deepEqual(listed("bibliography", "\\mysection{Αποτελέσματα}\n\\printbibliography"), [["Αποτελέσματα", 1, undefined], ["Βιβλιογραφία", 1, ""]]);
  assert.deepEqual(listed("bibliography", "\\mysection{ΑΠΟΤΕΛΕΣΜΑΤΑ}\n\\mybibliography*"), [["ΑΠΟΤΕΛΕΣΜΑΤΑ", 1, undefined], ["ΒΙΒΛΙΟΓΡΑΦΙΑ", 1, ""]], "capitals follow the last section");
  assert.deepEqual(listed("bibliography", "\\mybibliography[title={Sources \\& data}]\n% \\mybibliography\n\\printbibliography[heading=none]"), [["Sources & data", 1, ""]], "title= is used; comments and heading=none are not listed");
});

test("the caret is under the last heading that starts before it, and the state's reading is kept until the text changes", () => {
  const state = EditorState.create({ doc: report });
  const headings = stateHeadings(state);
  assert.equal(stateHeadings(state), headings);
  assert.equal(currentHeading(headings, report.indexOf("Text.")), 0);
  assert.equal(currentHeading(headings, report.indexOf("setup.png")), 1);
  assert.equal(currentHeading(headings, 0), -1);
});
