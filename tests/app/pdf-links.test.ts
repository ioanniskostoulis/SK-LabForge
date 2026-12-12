// Licensed under the GNU General Public License v2 or later. See LICENSE.
import test from "node:test";
import assert from "node:assert/strict";
import { destinationPoint, isOutsideLink, pdfLinks } from "../../source/app/pdf-links";

const rect = [10, 20, 60, 32];

test("a page's links are its web, mail and document links", () => {
  assert.deepEqual(pdfLinks([
    { subtype: "Link", rect, url: "https://doi.org/10.1021/ed100" },
    { subtype: "Link", rect, url: "mailto:lab@example.org" },
    { subtype: "Link", rect, dest: "cite.0@patel" },
    { subtype: "Text", rect, url: "https://example.org" },
    { subtype: "Link", rect },
  ]), [
    { rect, url: "https://doi.org/10.1021/ed100", dest: null },
    { rect, url: "mailto:lab@example.org", dest: null },
    { rect, url: null, dest: "cite.0@patel" },
  ]);
});

test("a link to a file or a script is left out", () => {
  for (const url of ["file:///etc/hosts", "javascript:alert(1)", "ftp://example.org/a"]) {
    assert.equal(isOutsideLink(url), false);
    assert.deepEqual(pdfLinks([{ subtype: "Link", rect, url }]), []);
  }
});

test("a destination gives the point it names", () => {
  assert.deepEqual(destinationPoint([{}, { name: "XYZ" }, 72, 700, null]), { x: 72, y: 700 });
  assert.deepEqual(destinationPoint([{}, { name: "FitH" }, 500]), { x: null, y: 500 });
  assert.deepEqual(destinationPoint([{}, { name: "FitR" }, 10, 20, 300, 400]), { x: 10, y: 400 });
  assert.deepEqual(destinationPoint([{}, { name: "Fit" }]), { x: null, y: null });
});
