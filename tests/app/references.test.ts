// Licensed under the GNU General Public License v2 or later. See LICENSE.
import test from "node:test";
import assert from "node:assert/strict";
import { bibliographyEntries, documentLabels, fileArgument, fileChoices, nameArgument } from "../../source/app/references";

test("bib entries give their key and a short description", () => {
  const entries = bibliographyEntries(`% comment\n@article{smith2020,\n  author = {Smith, Jane and Lee, Bo},\n  title = {A {Study} of Things},\n  year = 2020\n}\n@string{x = "y"}\n@book{lee1999, author = "Bo Lee", title = "Books", date = {1999-05-01}}`);
  assert.deepEqual(entries, [{ key: "smith2020", detail: "Smith et al. 2020, A Study of Things" }, { key: "lee1999", detail: "Lee 1999, Books" }]);
});

test("labels come from label keys, \\label and the default names of files", () => {
  const labels = documentLabels(`\\mysection[label=intro]{Introduction}\n\\mysubsection[label=aim]{Aim}\n\\myfigure[caption=Setup]{setup/photo.png}\n\\mytable{tables/runs/yields.tex}\n% \\mysection[label=hidden]{x}\n\\label{eq:a}`);
  assert.deepEqual(labels.map(label => label.name), ["intro", "aim", "fig:photo", "tab:yields", "eq:a"]);
  assert.equal(labels[0].detail, "Section: Introduction");
  assert.equal(labels[1].detail, "Subsection: Aim");
});

test("the name being chosen is found inside cite and reference arguments", () => {
  assert.deepEqual(nameArgument("see \\cite{smi"), { kind: "citation", typed: "smi", start: 10 });
  assert.deepEqual(nameArgument("\\parencite[p. 3]{a, b"), { kind: "citation", typed: "b", start: 20 });
  assert.deepEqual(nameArgument("\\myref{"), { kind: "label", typed: "", start: 7 });
  assert.deepEqual(nameArgument("\\myref[nom]{fig:x, ta"), { kind: "label", typed: "ta", start: 19 });
  assert.equal(nameArgument("\\cite{a} and text"), null);
});

test("side-by-side figures and plots list each part as an indexed label", () => {
  const labels = documentLabels(`\\myfigure[caption=Setups., subcaption={{Before}, {After, cleaned}}]{setup/before.png, after.png}\n\\myplot[label=plot:pair]{raw, fit}\n\\mytable{a, b}`);
  assert.deepEqual(labels.map(label => [label.name, label.detail]), [
    ["fig:before", "Figure: Setups."], ["fig:before[1]", "Figure part (a): Before"], ["fig:before[2]", "Figure part (b): After, cleaned"],
    ["plot:pair", "Plot raw, fit"], ["plot:pair[1]", "Plot part (a): raw"], ["plot:pair[2]", "Plot part (b): fit"], ["tab:a, b", "Table a, b"],
  ]);
});

test("only the form {{Before}, {After}} gives part texts; any other form falls back to the file name", () => {
  const detail = (keys: string) => documentLabels(`\\myfigure[label=f, subcaption=${keys}]{a.png, b.png}`).filter(label => label.name.endsWith("]")).map(label => label.detail);
  assert.deepEqual(detail("{{Mass, time}, {Yield}}"), ["Figure part (a): Mass, time", "Figure part (b): Yield"]);
  assert.deepEqual(detail("{{}, {After}}"), ["Figure part (a): a.png", "Figure part (b): After"]);
  assert.deepEqual(detail("{{At \\ce{H2O^{+}}}, {B}}"), ["Figure part (a): At \\ce{H2O^{+}}", "Figure part (b): B"], "braces inside a text");
  assert.deepEqual(detail("{Before, After}"), ["Figure part (a): a.png", "Figure part (b): b.png"]);
  assert.deepEqual(detail("{{Mass, time}, Yield}"), ["Figure part (a): a.png", "Figure part (b): b.png"]);
});

test("a name the class cannot look up is offered with its folder, one with spaces by itself", () => {
  const files = ["graphics/my setup/side view.png", "graphics/a/50%.png"];
  assert.deepEqual(fileChoices("figure", files).map(choice => choice.name), ["a/50%.png", "side view.png"]);
});

test("figure, plot and table commands offer the files of their folder", () => {
  assert.deepEqual(fileArgument("\\myfigure{"), { kind: "figure", typed: "", start: 10 });
  assert.deepEqual(fileArgument("\\myplot[caption={A}, width=0.5]{pl"), { kind: "plot", typed: "pl", start: 32 });
  assert.deepEqual(fileArgument("\\myfigure{a.png, b"), { kind: "figure", typed: "b", start: 17 });
  assert.equal(fileArgument("\\myfigure{a.png} text"), null);
  const files = ["main.tex", "graphics/b.png", "graphics/grid/a.jpg", "graphics/notes.txt", "plots/fit.tex", "tables/.hidden.tex", "tables/yields.tex", "tables/runs/one.tex"];
  const names = (choices: ReturnType<typeof fileChoices>) => choices.map(choice => choice.name);
  // A file in a subfolder is offered by its bare name, with the folder as the detail.
  assert.deepEqual(fileChoices("figure", files), [{ name: "a.jpg", detail: "In the folder grid." }, { name: "b.png" }]);
  assert.deepEqual(names(fileChoices("figure", files, ["b.png"])), ["a.jpg"]);
  assert.deepEqual(names(fileChoices("plot", files)), ["fit.tex"]);
  assert.deepEqual(fileChoices("table", files), [{ name: "one.tex", detail: "In the folder runs." }, { name: "yields.tex" }]);
});

test("a name used in two folders, or in the folder itself, is offered by its path", () => {
  const files = ["graphics/a/dup.png", "graphics/b/dup.png", "graphics/c/solo.png", "graphics/same.png", "graphics/d/same.png", "graphics/.hidden/ghost.png"];
  assert.deepEqual(fileChoices("figure", files), [
    { name: "a/dup.png", detail: "The name is used in several folders." }, { name: "b/dup.png", detail: "The name is used in several folders." },
    { name: "d/same.png", detail: "A file of the same name is in the folder itself." }, { name: "same.png" }, { name: "solo.png", detail: "In the folder c." },
  ]);
});
