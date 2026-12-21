// Licensed under the GNU General Public License v2 or later. See LICENSE.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classDefaults, classLineChange, presetNames, presetValues, readClassOptions, withStartOptions, customPaper, lengthInMm, paperDimensions, paperSide, paperSizes } from "../../source/app/document-class";

const apply = (text: string, change: ReturnType<typeof classLineChange>): string =>
  change ? text.slice(0, change.from) + change.insert + text.slice(change.to) : text;

test("the class line's options are read, with the class defaults for options left out", () => {
  assert.deepEqual(readClassOptions(readFileSync("assets/templates/report/main.tex", "utf8")),
    { preset: "default", language: "greek", fontsize: "10pt", bibliography: false, bibStyle: "numeric", paperSize: "a4" });
  assert.deepEqual(readClassOptions("\\documentclass{labforge}\n"), classDefaults);
  assert.deepEqual(readClassOptions("\\documentclass{.labforge}\n"), classDefaults);
  assert.deepEqual(readClassOptions("\\documentclass[ language = english , bibliography=false ]{labforge}"),
    { ...classDefaults, language: "english", bibliography: false });
  assert.equal(readClassOptions("\\documentclass{article}\n"), null);
  assert.equal(readClassOptions("% \\documentclass{labforge}\n\\documentclass{article}\n"), null);
});

test("changing an option rewrites only the class line and keeps other options in order", () => {
  const text = "% top\n\\documentclass[preset=report, fontsize=11pt, language=greek, bibliography]{labforge}\n\\begin{document}\n";
  assert.equal(apply(text, classLineChange(text, { preset: "thesis" })),
    "% top\n\\documentclass[preset=thesis, fontsize=11pt, language=greek, bibliography]{labforge}\n\\begin{document}\n");
  assert.equal(apply(text, classLineChange(text, { language: "english", bibliography: false })),
    "% top\n\\documentclass[preset=report, fontsize=11pt, language=english]{labforge}\n\\begin{document}\n");
  assert.equal(classLineChange(text, { preset: "report", bibliography: true }), null);
  assert.equal(apply("\\documentclass{labforge}", classLineChange("\\documentclass{labforge}", { language: "greek" })), "\\documentclass{labforge}");
  assert.equal(apply("\\documentclass{labforge}", classLineChange("\\documentclass{labforge}", { language: "english", bibliography: true })),
    "\\documentclass[language=english, bibliography]{labforge}");
  assert.equal(apply("\\documentclass[bibliography]{labforge}", classLineChange("\\documentclass[bibliography]{labforge}", { bibliography: false })),
    "\\documentclass{labforge}");
  assert.equal(classLineChange("\\documentclass{article}", { preset: "thesis" }), null);
  assert.equal(apply("\\documentclass{.labforge}", classLineChange("\\documentclass{.labforge}", { preset: "poster" })),
    "\\documentclass[preset=poster]{.labforge}");
});

test("font size is read and written like the other options", () => {
  assert.equal(readClassOptions("\\documentclass[fontsize=12pt]{labforge}")?.fontsize, "12pt");
  assert.equal(apply("\\documentclass{labforge}", classLineChange("\\documentclass{labforge}", { fontsize: "11pt" })), "\\documentclass[fontsize=11pt]{labforge}");
  assert.equal(apply("\\documentclass[fontsize=11pt]{labforge}", classLineChange("\\documentclass[fontsize=11pt]{labforge}", { fontsize: "12pt" })), "\\documentclass[fontsize=12pt]{labforge}");
});

test("style names come from uncommented settings.tex declarations", () => {
  assert.deepEqual(presetNames(readFileSync("assets/templates/report/settings.tex", "utf8")), ["default", "report", "thesis"]);
  assert.deepEqual(presetNames("% \\labforgepreset{ignored}{}\n\\labforgepreset{poster}{margin=2cm}\n\\labforgepreset{poster}{}"), ["default", "poster"]);
  assert.equal(presetValues("\\labforgepreset{poster}{margin=2cm, caption-color={blue}}", "poster"), "margin=2cm, caption-color={blue}");
});

test("bib-style is read, changed in place and added to a new report only when it is not the default", () => {
  const text = "\\documentclass[bibliography, bib-style=harvard]{.labforge}\n";
  assert.equal(readClassOptions(text)?.bibStyle, "harvard");
  assert.equal(readClassOptions("\\documentclass[bib-style=nature]{.labforge}")?.bibStyle, "nature");
  assert.equal(apply(text, classLineChange(text, { bibStyle: "apa" })), "\\documentclass[bibliography, bib-style=apa]{.labforge}\n");
  assert.equal(withStartOptions("\\documentclass[preset=default]{.labforge}", { bibStyle: "ieee" }), "\\documentclass[preset=default, bib-style=ieee]{.labforge}");
  for (const style of [undefined, "numeric", "x]{y}"]) assert.equal(withStartOptions("\\documentclass{.labforge}", { bibStyle: style }), "\\documentclass{.labforge}");
});

test("paper-size takes a name or a width and a height", () => {
  const sizes = (value: string) => { const page = paperDimensions(value); return page && [page.width.mm, page.height.mm]; };
  assert.deepEqual(sizes("A5"), [148, 210]);
  assert.deepEqual(sizes("17cm x 240mm"), [170, 240]);
  for (const bad of ["a9", "170 x 240", "170mm", "0mm x 5mm", "17,5cm x 1cm"]) assert.equal(paperDimensions(bad), null, bad);
  assert.deepEqual(["170", "17 cm", "6.5in", "17.5cm", "6.53in", "wide"].map(lengthInMm), [170, 170, 165.1, 175, 165.862, null]);
  const text = "\\documentclass[preset=default]{.labforge}";
  const custom = apply(text, classLineChange(text, { paperSize: customPaper(paperSide(170), paperSide(240)) }));
  assert.equal(custom, "\\documentclass[preset=default, paper-size=170mm x 240mm]{.labforge}");
  assert.equal(readClassOptions(custom)?.paperSize, "170mm x 240mm");
  assert.equal(withStartOptions(text, { paperSize: "b5", bibStyle: "apa" }), "\\documentclass[preset=default, bib-style=apa, paper-size=b5]{.labforge}");
  assert.equal(withStartOptions(text, { paperSize: "a9" }), text);
  // The class knows the same names.
  const cases = /\\str_case:VnTF \\l_tmpa_str \{([^\n]*)\}\n/.exec(readFileSync("assets/framework/labforge.cls", "utf8"))![1];
  const names = [...cases.matchAll(/\{(\w+)\}/g)].map(match => match[1]);
  assert.deepEqual(names.sort(), paperSizes.map(paper => paper.id).sort());
});

test("a custom paper keeps the unit of each side", () => {
  const page = paperDimensions("17cm x 250mm")!;
  assert.deepEqual([page.width.unit, page.height.unit], ["cm", null]);
  assert.equal(customPaper(page.width, page.height), "17cm x 250mm");
  assert.equal(customPaper(paperSide(605, "cm"), page.height), "60.5cm x 250mm");
  assert.equal(customPaper(page.width, paperSide(165.862, "in")), "17cm x 6.53in");
  // Points are read and shown in millimetres; the side that is not edited stays as it was written.
  const points = paperDimensions("400pt x 600pt")!;
  assert.deepEqual([points.width.mm, points.width.unit], [140.58, null]);
  assert.equal(customPaper(paperSide(170, "cm"), points.height), "17cm x 600pt");
});
