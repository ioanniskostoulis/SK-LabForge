// Licensed under the GNU General Public License v2 or later. See LICENSE.
import test from "node:test";
import assert from "node:assert/strict";
import { ownParts, partsProblems } from "forge-shell/app/parts";
import { inspectorParts, type InspectorHandlers, type InspectorState } from "../../source/app/inspector-parts";

const none = () => {};
const handlers: InspectorHandlers = {
  build: none, cancelBuild: none, openPdf: none, setBuilder: none, setPdfOpen: none, rename: () => true, newFile: none, newFolder: none, addFiles: none,
  drawPreset: none as never, drawLanguage: none as never, drawFontsize: none as never, drawPlotColours: none as never, drawBibliography: none as never,
  drawShowHidden: none as never, fillFileArea: none, outlineList: undefined as never,
};
const closed: InspectorState = {
  key: "none", hasReport: false, building: false, hasPdf: false, previewOnly: false, builder: "xelatex", pdfOpen: false, projectName: "",
  presetChoices: [["default", "Default"], ["report", "Report"], ["thesis", "Thesis"]], preset: "default", language: "greek", fontsize: "10pt",
  showHidden: false, treeEmpty: true,
};
const open: InspectorState = { ...closed, key: "report-1", hasReport: true, hasPdf: true, projectName: "Lab report", treeEmpty: false };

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

// A released shell part replaces its own row: this list then changes with the shell.
test("the Inspector's own rows are the ones the shell has no part for", () => {
  assert.deepEqual(ownParts(inspectorParts(open, handlers)), [
    { section: "Build", reason: "OPEN-096" },
    { section: "Document", reason: "OPEN-096" }, { section: "Document", reason: "OPEN-096" }, { section: "Document", reason: "OPEN-096" },
    { section: "Document", reason: "OPEN-096" }, { section: "Document", reason: "OPEN-096" },
    { section: "Files", reason: "OPEN-096" }, { section: "Files", reason: "OPEN-096" }, { section: "Files", reason: "OPEN-098" },
    { section: "Outline", reason: "OPEN-098" },
  ]);
});
