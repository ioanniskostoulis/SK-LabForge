// Licensed under the GNU General Public License v2 or later. See LICENSE.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pageText } from "../../source/app/pdf-text";

test("the PDF text layer uses the size, stretch and turn pdf.js gives each piece, so a selection fits the print (DEF-129)", () => {
  const library = readFileSync("node_modules/pdfjs-dist/build/pdf.mjs", "utf8");
  const layer = library.slice(library.indexOf("class TextLayer"));
  const rule = /#pdf-stage \.preview-text span[^{]*\{([^}]*)\}/.exec(readFileSync("public/app.css", "utf8"))?.[1] ?? "";
  for (const name of ["--font-height", "--scale-x", "--rotate", "--min-font-size"]) {
    assert.ok(layer.includes(`setProperty("${name}"`), `pdf.js still sets ${name}`);
    assert.ok(rule.includes(`var(${name}`), `app.css uses ${name}`);
  }
  // The viewer sets the scale itself: pdf.js leaves it to its own viewer, which LabForge does not use.
  assert.ok(rule.includes("var(--total-scale-factor)"));
  assert.ok(readFileSync("source/app/pdf-viewer.ts", "utf8").includes('setProperty("--total-scale-factor"'));
});

test("the text Copy takes after Select all keeps its lines and skips items without text", () => {
  assert.equal(pageText([{ type: "beginMarkedContent" }, { str: "Το μοριακό", hasEOL: false }, { str: " βάρος", hasEOL: true }, { str: "", hasEOL: false }, { str: "του κλάσματος", hasEOL: true }]), "Το μοριακό βάρος\nτου κλάσματος");
});
