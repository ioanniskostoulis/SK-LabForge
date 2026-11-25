// Licensed under the GNU General Public License v2 or later. See LICENSE.
import test from "node:test";
import assert from "node:assert/strict";
import { latexEditorDefaults, latexOptionCommand, legacyEditorPreferences, restoreEditorOptions, restoreEditorSettings, editorDefaults } from "../../source/app/editor-settings";

test("LabForge's own editor options restore valid values and keep defaults otherwise", () => {
  assert.deepEqual(restoreEditorSettings(undefined), latexEditorDefaults);
  assert.deepEqual(restoreEditorSettings({ mathPreview: true, commandLanguage: "yes", minimap: true }), { ...latexEditorDefaults, mathPreview: true });
  assert.deepEqual(restoreEditorOptions({ tabSize: 3, minimap: true, mathPreview: true }), { ...editorDefaults, minimap: true, mathPreview: true });
});

test("the shared options LabForge stored itself move to the shell's names once", () => {
  assert.equal(legacyEditorPreferences(undefined), null);
  assert.equal(legacyEditorPreferences({ mathPreview: true }), null);
  assert.deepEqual(legacyEditorPreferences({ autoClose: false, bracketColors: false, bracketDimmed: true, cursorMargin: false, trimSave: true, minimap: true, tabSize: 2, smoothBlink: "yes" }),
    { closeBrackets: false, bracketColours: false, dimBrackets: true, caretMargin: false, trimOnSave: true, minimap: true, tabSize: 2 });
  assert.deepEqual(legacyEditorPreferences({ tabSize: 3 }), null);
  assert.deepEqual(legacyEditorPreferences({ bracketStyle: "grey" }), { dimBrackets: true, bracketColours: false });
  assert.deepEqual(legacyEditorPreferences(undefined, false), { wrap: false });
  assert.deepEqual(legacyEditorPreferences({ wrap: true }, false), { wrap: true });
});

test("mathpreview and commandlanguage show and set LabForge's options", () => {
  assert.deepEqual(latexOptionCommand("mathpreview", [], latexEditorDefaults), { lines: ["Math preview is off."] });
  assert.deepEqual(latexOptionCommand("mathpreview", ["on"], latexEditorDefaults), { lines: ["Math preview enabled."], patch: { mathPreview: true } });
  assert.deepEqual(latexOptionCommand("commandlanguage", ["off"], latexEditorDefaults), { lines: ["English input for LaTeX commands is already off."] });
  assert.equal(latexOptionCommand("mathpreview", ["maybe"], latexEditorDefaults), null);
  assert.equal(latexOptionCommand("mathpreview", ["on", "x"], latexEditorDefaults), null);
  assert.equal(latexOptionCommand("minimap", ["on"], latexEditorDefaults), null);
});
