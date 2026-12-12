// Licensed under the GNU General Public License v2 or later. See LICENSE.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pageText } from "../../source/app/pdf-text";

test("the PDF text layer uses the size, stretch and turn pdf.js gives each piece, so a selection fits the print (DEF-129)", () => {
  const library = readFileSync("node_modules/pdfjs-dist/build/pdf.mjs", "utf8");
  const layer = library.slice(library.indexOf("class TextLayer"));
  // The shell has these rules since 2.7.33 and sets the scale; LabForge adds none of its own.
  const rule = /\.preview-text span:not\(\.markedContent\)\s*\{([^}]*)\}/.exec(readFileSync("node_modules/forge-shell/assets/styles/shell.css", "utf8"))?.[1] ?? "";
  for (const name of ["--font-height", "--scale-x", "--rotate", "--min-font-size"]) {
    assert.ok(layer.includes(`setProperty("${name}"`), `pdf.js still sets ${name}`);
    assert.ok(rule.includes(`var(${name}`), `the shell uses ${name}`);
  }
  assert.ok(rule.includes("var(--total-scale-factor)"));
  assert.ok(!readFileSync("public/app.css", "utf8").includes(".preview-text"), "app.css leaves the text layer to the shell");
});

test("the text Copy takes after Select all keeps its lines and skips items without text", () => {
  assert.equal(pageText([{ type: "beginMarkedContent" }, { str: "Το μοριακό", hasEOL: false }, { str: " βάρος", hasEOL: true }, { str: "", hasEOL: false }, { str: "του κλάσματος", hasEOL: true }]), "Το μοριακό βάρος\nτου κλάσματος");
});
