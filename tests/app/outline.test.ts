// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The Outline's headings: the report's \mysection levels, at the start of their command.
import test from "node:test";
import assert from "node:assert/strict";
import { EditorState } from "@codemirror/state";
import { currentHeading } from "forge-shell/app/editor-outline";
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
  assert.deepEqual(latexHeadings(text).map(({ title, level }) => [title, level]), [["Long title", 1], ["Plain", 2], ["Results", 1], ["Appendix A. Raw data", 1], ["Runs", 2]]);
  assert.deepEqual(latexHeadings("\\chapter{One}\n\\section{Two}\n\\partial{x}").map(({ title, level }) => [title, level]), [["One", 0], ["Two", 1]]);
});

test("the caret is under the last heading that starts before it, and the state's reading is kept until the text changes", () => {
  const state = EditorState.create({ doc: report });
  const headings = stateHeadings(state);
  assert.equal(stateHeadings(state), headings);
  assert.equal(currentHeading(headings, report.indexOf("Text.")), 0);
  assert.equal(currentHeading(headings, report.indexOf("setup.png")), 1);
  assert.equal(currentHeading(headings, 0), -1);
});
