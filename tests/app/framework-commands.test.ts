// Licensed under the GNU General Public License v2 or later. See LICENSE.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EditorState } from "@codemirror/state";
import { keyTip, afterNominativeArticle, commandAt, findFrameworkCommand, frameworkCommands, frameworkKeys, keysContext, latexHelp, refSnippet } from "../../source/app/framework-commands";
import { completeLatex } from "../../source/app/latex-editor";

/** The completions at the end of `doc`, as the editor's registry gives them. */
const complete = (doc: string) => { const result = completeLatex(doc); return result && { from: result.from, options: result.items }; };

test("every catalogue command is in FRAMEWORK.md and uses keys from the shared list", () => {
  const framework = readFileSync("documentation/user/FRAMEWORK.md", "utf8");
  for (const command of frameworkCommands) {
    assert.ok(framework.includes(`\\${command.name}`), command.name);
    for (const key of command.keys) assert.ok(frameworkKeys[key], `${command.name}: ${key}`);
    assert.ok(command.syntax.startsWith(`\\${command.name}`), command.name);
    assert.ok(command.example.startsWith(`\\${command.name}`), command.name);
  }
});

test("lookup accepts a backslash and falls back from a starred name", () => {
  assert.equal(findFrameworkCommand("\\myfigure")?.name, "myfigure");
  assert.equal(findFrameworkCommand("\\mygraphics"), undefined);
  assert.equal(findFrameworkCommand("myref*")?.name, "myref*");
  assert.equal(findFrameworkCommand("mytable*")?.name, "mytable");
  assert.equal(findFrameworkCommand("unknown"), undefined);
});

test("the hover finds the command under the pointer", () => {
  assert.equal(commandAt("See \\myfigure[width=1]{a}", 6)?.command.name, "myfigure");
  assert.equal(commandAt("See \\myref*{x}", 8)?.command.name, "myref*");
  // A standard command has an entry too; one that is in no list has none.
  assert.equal(commandAt("See \\textbf{x}", 6)?.command.name, "textbf");
  assert.equal(commandAt("See \\nosuchcommand{x}", 6), null);
  assert.equal(commandAt("See \\myfigure{a}", 1), null);
});

test("the latex verb lists commands and shows one entry", () => {
  assert.equal(latexHelp("")!.length, frameworkCommands.length + 2);
  // Typed Terminal rows: the entry, its keys as usage rows of depth 1, then the example.
  const entry = latexHelp("\\mytable")!.map(line => typeof line === "string" ? line : line.type === "usage" ? `${line.depth}|${line.label}` : `${line.type}|${"label" in line ? line.label : ""}`);
  assert.equal(entry[0], "entry|\\mytable[<keys>]{<file>}");
  assert.ok(entry.includes("1|place"));
  assert.equal(entry.at(-1), "example|");
  assert.equal(latexHelp("nothing"), null);
});

test("completion offers framework commands first and key names inside brackets", () => {
  assert.deepEqual(complete("\\mys")!.options.map(option => option.label), ["\\mysection{}", "\\mysection*{}", "\\mysubsection{}", "\\mysubsection*{}", "\\mysubsubsection{}", "\\mysubsubsection*{}", "\\mysymbol{}{}"]);
  const keys = complete("\\myfigure[ca")!;
  assert.deepEqual(keys.options.map(option => option.label), ["caption", "caption-align", "caption-width"]);
  assert.equal(keys.from, "\\myfigure[".length);
  assert.ok(!complete("\\myfigure[caption=x, ")!.options.some(option => option.label === "caption"));
  assert.deepEqual(complete("\\myplot[place=w")!.options.map(option => option.label), ["wrap", "wrap-left"]);
  assert.deepEqual(complete("\\myformula[place=")!.options.map(option => option.label), ["span"], "formulas only run across the columns");
  assert.equal(complete("\\mythesis[plac")!.options[0].detail, "City, printed before the date. Default: not printed.");
  assert.deepEqual(complete("\\myplot[place=sp")!.options.map(option => option.label), ["span", "span-top", "span-bottom"]);
  assert.equal(complete("\\mylineskip[x"), null);
  assert.equal(keysContext("\\myfigure[caption={a, b}, wi")?.typed, "wi");
});

test("my… commands are offered without the backslash from three letters", () => {
  assert.deepEqual(complete("mypl")!.options.map(option => option.label), ["\\myplot{}"]);
  assert.equal(complete("mypl")!.from, 0);
  assert.ok(complete("Text mys")!.options.length >= 3);
  assert.equal(complete("my"), null);
  assert.equal(complete("myself"), null);
  assert.equal(complete("amypl"), null);
  assert.equal(complete("% mypl"), null);
  assert.equal(complete("\\mypl")!.from, 0);
  assert.equal(complete("mylineskip"), null);
});

test("a nominative article before \\myref chooses [nom]", () => {
  assert.ok(afterNominativeArticle("Όπως φαίνεται, ο "));
  assert.ok(afterNominativeArticle("Ο"));
  assert.ok(afterNominativeArticle("ή "));
  assert.ok(!afterNominativeArticle("στον "));
  assert.ok(!afterNominativeArticle("του "));
  assert.ok(!afterNominativeArticle("mo "));
  assert.equal(refSnippet("ο "), "myref[nom]{}");
  assert.equal(refSnippet("στον "), "myref{}");
  assert.ok(complete("ο \\myre")!.options.some(option => option.label === "\\myref[nom]{}"));
  assert.ok(complete("στον \\myre")!.options.some(option => option.label === "\\myref{}"));
});

test("\\mytable is offered before \\mytableofcontents, which takes a depth", () => {
  const names = complete("\\mytab")!.options.map(item => item.label.replace(/^\\|[{[].*$/g, ""));
  assert.ok(names.indexOf("mytable") >= 0 && names.indexOf("mytable") < names.indexOf("mytableofcontents"), names.join(" "));
  assert.deepEqual(frameworkKeys.depth.values, ["1", "2", "3"]);
  assert.deepEqual(findFrameworkCommand("mytableofcontents")?.keys, ["depth"]);
});

test("a key tip is one short line: what it is, its values and its default", () => {
  assert.equal(keyTip(frameworkKeys.place), "Where the block goes: top, bottom, span, span-top, span-bottom, wrap, wrap-left. Default: here.");
  assert.equal(keyTip(frameworkKeys.depth), "Heading levels in the table of contents: 1, 2, 3. Default: 3.");
  assert.equal(keyTip(frameworkKeys.width), "A length such as 8cm, or a fraction of the column such as 0.5; with several files, the width of each. Default: the column width.");
  for (const key of Object.values(frameworkKeys)) {
    assert.ok(key.default, `${key.name} has a default`);
    assert.doesNotMatch(keyTip(key), /\u00b7|\.\./, key.name);
    assert.ok(!(key.values ?? []).some(value => key.accepted?.includes(value)), `${key.name} offers no hidden value`);
  }
  // The same line is the hover card's, the completion's and the Terminal's.
  assert.equal(complete("\\myfigure[pla")!.options[0].detail, keyTip(frameworkKeys.place));
  const rows = latexHelp("\\myfigure")!.flatMap(line => typeof line !== "string" && line.type === "usage" ? [line] : []);
  assert.equal(rows.find(row => row.label === "place")?.comment, keyTip(frameworkKeys.place));
});
