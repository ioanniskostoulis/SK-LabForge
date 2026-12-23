// Licensed under the GNU General Public License v2 or later. See LICENSE.
import test from "node:test";
import assert from "node:assert/strict";
import { allFields, numberShown, readNumberValue, type GeneratorNumber } from "forge-shell/app/generator-fields";
import { setFormats } from "forge-shell/app/formats";
import { shapedChoices } from "forge-shell/app/select-control";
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

test("every select's shape names only values its list offers, for a table and a plot", () => {
  for (const kind of ["table", "plot"] as const) for (const files of [[], ["a.xlsx"]]) {
    const { host } = generatorPaneHost(kind, app(files), () => {});
    const values = host.defaults();
    for (const field of allFields(host.form(values))) {
      if (field.kind !== "select" || !field.shape) continue;
      const offered = field.choices.map(([value]) => value);
      const named = [...(field.shape.lead ?? []), ...(field.shape.groups ?? []).flatMap(group => group.values)];
      shapedChoices(offered.map(value => ({ value, label: value })), field.shape);
      for (const value of named) assert.ok(offered.includes(value), `${kind} ${field.key}: ${value}`);
    }
  }
});

test("hand-edited code cannot choose a source the report does not have", () => {
  const { host } = generatorPaneHost("table", app(["a.xlsx"]), () => {});
  const read = host.read!("% data: missing.xlsx, A1:B2\n\\begin{labtable}{lr}\n\\end{labtable}\n", host.defaults());
  assert.equal(read.source, undefined);
  assert.equal(read.align, "lr");
});

test("sizes already typed follow a change of the number format", () => {
  const { host } = generatorPaneHost("plot", app(["a.xlsx"]), () => {});
  const values = { ...host.defaults(), width: "8.5cm", height: ".5in", points: "0,0 1.5,2" };
  host.form(values);
  try {
    setFormats({ numbers: "point-comma" }); host.form(values);
    assert.deepEqual([values.width, values.height, values.points], ["8,5cm", "0,5in", "0,0 1.5,2"]);
    setFormats({ numbers: "space-point" }); host.form(values);
    assert.deepEqual([values.width, values.height], ["8.5cm", "0.5in"]);
  } finally { setFormats({ numbers: "point" }); }
});

test("Row height is a number field: text is refused, a value is kept within bounds, Auto or empty follows the report, and it is shown in the number format", () => {
  const { host } = generatorPaneHost("table", app(["a.xlsx"]), () => {});
  const field = allFields(host.form({ ...host.defaults() })).find(item => item.key === "spread") as GeneratorNumber & { label: string };
  assert.deepEqual([field.kind, field.min, field.max, field.auto], ["number", 0.5, 4, "Auto"]);
  assert.ok("problem" in readNumberValue(field, "tall"));
  assert.equal((readNumberValue(field, "9") as { value: string }).value, "4");
  assert.equal((readNumberValue(field, "Auto") as { value: string }).value, "");
  assert.equal((readNumberValue(field, "") as { value: string }).value, "");
  assert.equal((readNumberValue(field, "1.2") as { value: string }).value, "1.2");
  assert.equal(numberShown(field, ""), "Auto");
  try {
    setFormats({ numbers: "comma" });
    assert.equal(numberShown(field, "1.2"), "1,2");
    assert.equal((readNumberValue(field, "1,2") as { value: string }).value, "1.2");
  } finally { setFormats({ numbers: "point" }); }
});
