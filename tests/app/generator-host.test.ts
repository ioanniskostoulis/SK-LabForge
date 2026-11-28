// Licensed under the GNU General Public License v2 or later. See LICENSE.
import test from "node:test";
import assert from "node:assert/strict";
import { allFields } from "forge-shell/app/generator-fields";
import { generatorPaneHost, type GeneratorApp } from "../../source/app/generator-host";

const app = (files: string[]): GeneratorApp => ({
  desktop: true, project: () => "report", dataFiles: () => files, pickSource: async () => "elsewhere.xlsx", sheets: async () => ["Sheet1"],
  code: async () => "", build: async () => ({ pdf: null, cached: false, error: "no", diagnostics: [] }), pages: async () => ({ kind: "pdf", pages: [], draw: async () => {} }),
  save: async () => {}, problem: () => {}, tabSize: () => 4, language: [], editorOptions: [],
  shares: { optionsShare: () => 1 / 3, saveOptionsShare: () => {}, codeShare: () => 0.5, saveCodeShare: () => {} },
});

test("a new source starts on the Auto sheet, and a source the report lost falls back", () => {
  const files = ["a.xlsx", "b.xlsx"];
  const { host, stale, fallback } = generatorPaneHost("table", app(files), () => {});
  const values = host.defaults();
  assert.equal(values.source, "a.xlsx");
  values.sheet = "Sheet1"; host.form(values);
  assert.equal(values.sheet, "Sheet1");
  values.source = "b.xlsx"; host.form(values);
  assert.equal(values.sheet, "");
  files.splice(0, 2, "c.xlsx");
  assert.ok(stale(values));
  assert.equal(fallback().source, "c.xlsx");
});

test("incomplete options throw their sentence, and the rewrite keeps hand edits and the settings line current", async () => {
  const { host } = generatorPaneHost("plot", app([]), () => {});
  const values = { ...host.defaults(), source: "custom:function" };
  await assert.rejects(async () => host.code({ ...values, expression: "" }), /function of x/);
  const fresh = await host.code(values);
  const edited = `${fresh}% mine\n`;
  assert.ok(host.rewrite!(edited, fresh, [], values).includes("% mine"));
  assert.ok(host.hiddenLine!(fresh.split("\n")[0]));
  const owns = allFields(host.form(values)).find(field => field.key === "xlabel")!.owns;
  assert.deepEqual(owns, ["axis:xlabel"]);
});

test("hand-edited code cannot choose a source the report does not have", () => {
  const { host } = generatorPaneHost("table", app(["a.xlsx"]), () => {});
  const read = host.read!("% data: missing.xlsx, A1:B2\n\\begin{labtable}{lr}\n\\end{labtable}\n", host.defaults());
  assert.equal(read.source, undefined);
  assert.equal(read.align, "lr");
});
