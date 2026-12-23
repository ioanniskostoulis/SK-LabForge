// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The order of every list of choices LabForge defines (GUIDELINES-CORE.md, Order of a list; OPEN-221): each has its kind
// here, and a natural one is checked in the order it is shown. The data sources and sheets of the generator panes are the
// report's own files, fonts and palettes are the shell's, and on/off choices are the shell's order.
import assert from "node:assert/strict";
import test from "node:test";
import { allFields } from "forge-shell/app/generator-fields";
import { listOrderProblems, shapedChoices, type ListOrderKind, type SelectChoice } from "forge-shell/app/select-control";
import { PAPER_SIZE } from "forge-shell/app/standard-fields";
import { bibStyles, fontSizes, languages, paperSizes } from "../../source/app/document-class";
import { generatorPaneHost, type GeneratorApp } from "../../source/app/generator-host";
import { BUILDERS } from "../../source/app/inspector-parts";

const words = (list: readonly (string | number)[]): SelectChoice[] => list.map(value => ({ value: String(value), label: String(value) }));
const area = (id: string): number => { const paper = paperSizes.find(item => item.id === id)!; return paper.width * paper.height; };

const LISTS: Readonly<Record<string, readonly [ListOrderKind, readonly SelectChoice[], ((value: string) => number)?]>> = {
  "font size": ["natural", words(fontSizes), value => Number(value.replace("pt", ""))],
  "PDF builder": ["fixed", words(BUILDERS.map(([value]) => value))],
  "language": ["fixed", words(languages)],
  "reference style": ["fixed", words(bibStyles.map(style => style.id))],
};

test("paper sizes are the shell's Paper size field, a series at a time, A, B, then Letter and Legal, each smallest first", () => {
  const lines = shapedChoices(PAPER_SIZE.options.map(option => ({ value: option.id, label: option.name })), PAPER_SIZE.shape);
  const series = lines.map(item => item.separator ? "-" : item.value).join(" ").split(" - ").map(group => group.split(" "));
  assert.deepEqual(series, [["a6", "a5", "a4", "a3"], ["b5", "b4"], ["letter", "legal"]]);
  for (const group of series) assert.deepEqual(listOrderProblems("natural", words(group), { numeric: area }), [], group.join(" "));
});

test("every list LabForge defines is in the order of its kind", () => {
  for (const [name, [kind, choices, numeric]] of Object.entries(LISTS)) assert.deepEqual(listOrderProblems(kind, choices, { numeric }), [], name);
});

test("the Sheet list has the file's sheets in the file's order, then Auto", async () => {
  const app: GeneratorApp = {
    desktop: true, project: () => "report", dataFiles: () => ["a.xlsx"], pickSource: async () => null, sheets: async () => ["Sheet2", "Sheet1"],
    code: async () => "", build: async () => ({ pdf: null, cached: false, error: "no", diagnostics: [] }), pages: async () => ({ kind: "pdf", pages: [], draw: async () => {} }),
    save: async () => {}, problem: () => {}, tabSize: () => 4, language: [], editorOptions: [],
    shares: { optionsShare: () => 1 / 3, saveOptionsShare: () => {}, codeShare: () => 0.5, saveCodeShare: () => {} },
  };
  const { host } = generatorPaneHost("table", app, () => {});
  const values = host.defaults();
  host.form(values);
  await new Promise(resolve => setImmediate(resolve));
  const sheet = allFields(host.form(values)).find(field => field.key === "sheet") as unknown as { choices: [string, string][] };
  assert.deepEqual(sheet.choices.map(([value]) => value), ["Sheet2", "Sheet1", ""]);
});
