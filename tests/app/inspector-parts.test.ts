// Licensed under the GNU General Public License v2 or later. See LICENSE.
import test from "node:test";
import assert from "node:assert/strict";
import { ownParts, partsProblems } from "forge-shell/app/parts";
import { PAPER_SIZE } from "forge-shell/app/standard-fields";
import { fileTreeSpec, filesDefaults } from "../../source/app/file-browser";
import { bibStyles } from "../../source/app/document-class";
import { inspectorParts, type InspectorHandlers, type InspectorState } from "../../source/app/inspector-parts";

const none = () => {};
const handlers: InspectorHandlers = {
  build: none, cancelBuild: none, openPdf: none, revealPdf: none, setBuilder: none, setPdfOpen: none, rename: () => true, newFile: none, newFolder: none, addFiles: none,
  setClass: none, setPlotColours: none, setShowHidden: none, fileTree: () => fileTreeSpec([], { enabled: false, settings: filesDefaults, selection: { path: null }, collapsed: new Set(),
  open: none, reveal: none, trash: none, add: none, drop: none, rename: none, newFile: none as never, newFolder: none as never, copy: none, warn: none, problem: none,
  insert: none, readText: none as never, copyText: none as never, notice: none, editMain: none, rerender: none } as never), headings: () => [],
};
const closed: InspectorState = {
  key: "none", hasReport: false, building: false, hasPdf: false, previewOnly: false, fileManager: "Finder", builder: "xelatex", pdfOpen: false, projectName: "",
  presetChoices: [["default", "Default"], ["report", "Report"], ["thesis", "Thesis"]], preset: "default", language: "greek", fontsize: "10pt", paperSize: "a4",
  classEditable: false, bibliography: false, bibStyle: "numeric", bibStyles, plotColours: "black", plotChoices: [{ value: "black", label: "Black", colours: [] }], showHidden: false,
};
const open: InspectorState = { ...closed, key: "report-1", hasReport: true, hasPdf: true, projectName: "Lab report", classEditable: true };

test("the Inspector's parts break no rule with no report open", () => {
  assert.deepEqual(partsProblems(inspectorParts(closed, handlers)), []);
});

test("the Inspector's parts break no rule with a report open", () => {
  assert.deepEqual(partsProblems(inspectorParts(open, handlers)), []);
});

test("the Inspector's sections come in the order Build, Document, Files, Outline", () => {
  const sections = inspectorParts(open, handlers).sections;
  assert.deepEqual(sections.map(section => [section.key, section.title, section.place]),
    [["build", "Build", "workspace"], ["project", "Document", "document"], ["files", "Files", "content"], ["outline", "Outline", "content"]]);
  assert.equal(inspectorParts(closed, handlers).key, "none");
  assert.equal(inspectorParts(open, handlers).key, "report-1");
});

// Every row is a shell part now: no escape hatch is left.
test("the Inspector has no own rows", () => {
  assert.deepEqual(ownParts(inspectorParts(open, handlers)), []);
  assert.deepEqual(ownParts(inspectorParts(closed, handlers)), []);
});

type Row = ReturnType<typeof inspectorParts>["sections"][number]["rows"][number];
const row = (state: InspectorState, id: string): Row => inspectorParts(state, handlers).sections.flatMap(section => section.rows).find(item => item.id === id)!;
const buttons = (state: InspectorState, id: string) => (row(state, id) as Extract<Row, { part: "buttons" }>).buttons;

test("the Build button is Cancel while building, and cancels", () => {
  const calls: string[] = [];
  const own = { ...handlers, build: () => calls.push("build"), cancelBuild: () => calls.push("cancel") };
  const at = (state: InspectorState) => (inspectorParts(state, own).sections[0].rows[0] as Extract<Row, { part: "buttons" }>).buttons[0];
  assert.equal(at(open).label, "Build PDF");
  assert.equal(at({ ...open, building: true }).label, "Cancel");
  at(open).onClick(); at({ ...open, building: true }).onClick();
  assert.deepEqual(calls, ["build", "cancel"]);
});

test("a disabled button keeps its tip, which says why", () => {
  assert.deepEqual(buttons(closed, "build-actions").slice(0, 2).map(button => [button.label, button.disabled, button.tip]),
    [["Build PDF", true, null], ["Open PDF", true, "Build the PDF first."]]);
  assert.equal(buttons({ ...open, previewOnly: true }, "build-actions")[0].tip, "Building needs the LabForge desktop app.");
  assert.deepEqual(buttons(closed, "build-actions").slice(2).map(button => [button.label, button.disabled, button.tip]), [["Show in Finder", true, "Build the PDF first."]]);
  assert.deepEqual(buttons(open, "build-actions").slice(2).map(button => [button.disabled, button.tip]), [[false, null]]);
  assert.equal(buttons({ ...open, previewOnly: true }, "build-actions")[2].disabled, true);
  assert.deepEqual(buttons(closed, "file-actions").map(button => [button.label, button.disabled, button.tip]),
    [["New file", true, "Open a report first."], ["New folder", true, "Open a report first."], ["Add files…", true, "Open a report first."]]);
  assert.deepEqual(buttons(open, "file-actions").map(button => [button.disabled, button.tip]), [[false, null], [false, null], [false, "Copies files into the report."]]);
});

test("the class rows carry their tips and follow the class line", () => {
  const preset = row(open, "preset") as Extract<Row, { part: "dropdown" }>;
  assert.equal(preset.spec.tip, "Sets preset= in the class line of main.tex.");
  assert.equal(preset.row.tip, preset.spec.tip);
  assert.equal(preset.spec.disabled, false);
  assert.equal((row(closed, "language") as Extract<Row, { part: "dropdown" }>).spec.disabled, true);
  assert.equal((row(open, "bibliography") as Extract<Row, { part: "check" }>).spec.tip?.startsWith("Whether main.tex loads a bibliography"), true);
});

test("Reference style needs Bibliography", () => {
  const style = (state: InspectorState) => (row(state, "bib-style") as Extract<Row, { part: "dropdown" }>).spec;
  assert.deepEqual([style(open).disabled, style(open).tip], [true, "Turn on Bibliography first."]);
  assert.equal(style({ ...open, bibliography: true }).disabled, false);
  assert.equal(style({ ...closed, bibliography: true }).disabled, true);
});

test("a custom paper shows its width and height, and takes other units", () => {
  assert.equal(row(open, "paper-width"), undefined);
  const set: (string | undefined)[] = [];
  const parts = inspectorParts({ ...open, paperSize: "170mm x 240mm" }, { ...handlers, setClass: patch => { set.push(patch.paperSize); } });
  assert.deepEqual(partsProblems(parts), []);
  const find = (id: string) => parts.sections.flatMap(section => section.rows).find(item => item.id === id)!;
  const height = (find("paper-height") as Extract<Row, { part: "value" }>).spec;
  assert.equal(height.value, 240);
  assert.equal(height.onCommit!(height.parse!("25cm")!), true);
  assert.equal(typeof height.onCommit!(5), "string");
  assert.equal(height.shownIn, null);
  assert.equal(height.onCommit!(250, "cm"), true);
  const size = (find("paper-size") as Extract<Row, { part: "dropdown" }>).spec;
  assert.equal(size.value, "custom");
  // The shell's Paper size field: the A series, the B series, Letter and Legal, then Custom…, which opens the two size
  // rows; the shell draws a line between each two parts from the shape.
  assert.deepEqual(size.choices.map(item => item.type === "choice" ? item.label : "-"), ["A6", "A5", "A4", "A3", "B5", "B4", "Letter", "Legal", "Custom…"]);
  assert.deepEqual(size.shape, PAPER_SIZE.shape);
  size.onChange("a5");
  assert.deepEqual(set, ["170mm x 250mm", "170mm x 25cm", "a5"]);
});

test("a paper side opens in the unit the report keeps", () => {
  const side = (id: string) => (row({ ...open, paperSize: "17cm x 250mm" }, id) as Extract<Row, { part: "value" }>).spec;
  assert.deepEqual([side("paper-width").value, side("paper-width").shownIn], [170, "cm"]);
  assert.deepEqual([side("paper-height").value, side("paper-height").shownIn], [250, null]);
});

test("Builder, Preview PDF and Plot colours are disabled with no report open", () => {
  const disabled = (state: InspectorState, id: string) => {
    const item = row(state, id) as Extract<Row, { part: "dropdown" | "check" }>;
    return "row" in item ? [item.row.disabled, item.spec.disabled] : [item.spec.disabled];
  };
  assert.deepEqual(disabled(closed, "builder"), [true, true]);
  assert.deepEqual(disabled(closed, "preview-pdf"), [true]);
  assert.deepEqual(disabled(closed, "plot-colours"), [true, true]);
  assert.deepEqual(disabled(open, "builder"), [false, false]);
  assert.deepEqual(disabled(open, "preview-pdf"), [false]);
  assert.deepEqual(disabled(open, "plot-colours"), [false, false]);
});
