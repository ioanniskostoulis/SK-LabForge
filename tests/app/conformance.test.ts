// Licensed under the GNU General Public License v2 or later. See LICENSE.
import assert from "node:assert/strict";
import test from "node:test";
import { blockConformance } from "forge-shell/app/conformance";
import { catalogProblems } from "forge-shell/app/command-help";
import { settingsPages as definedPages } from "forge-shell/app/settings-block";
import { appInfo } from "forge-shell/app/about";
import { createEditorPreferences } from "forge-shell/app/editor-preferences";
import { createTerminalPreferences } from "forge-shell/app/terminal-preferences";
import { menuBarMenus } from "forge-shell/app/menu-bar";
import { MENU_BAR } from "../../source/app/app-menus";
import { BLOCKS, ENVIRONMENT, PROFILE, catalog } from "../../source/app/commands";
import { SETTINGS } from "../../source/app/app-settings";
import { plotPaletteRow } from "../../source/app/generator-commands";

const settingsPages = () => definedPages(SETTINGS, {
  subscribe: () => () => {},
  general: { settings: { appearance: "dark", showInspector: true, inspectorSide: "right", showBottomPanel: true, autosave: "off", smoothFieldCaret: true, dataPalette: "black" }, update: () => {}, dataPalette: plotPaletteRow },
  terminal: { fontSize: () => 12, setFontSize: () => {}, preferences: createTerminalPreferences() },
  editor: createEditorPreferences(), health: null, figures: null,
  export: { value: () => "ask", set: () => {}, default: "ask", figure: null },
  updates: { info: appInfo(PROFILE.identity, { logo: "", version: "0.0.0" }), storageKey: `${PROFILE.identity.id}.updates.preferences`, platform: null, install: null, prepare: null, onProgress: null, request: null },
});

test("LabForge words its shared commands, menus and Settings as the shell does", () => {
  for (const [desktop, nativeAppMenu] of [[false, false], [true, true], [true, false]]) {
    const menus = menuBarMenus(MENU_BAR, { hasDocument: true, hasSelection: false, recent: ["/a/one.lfg"], autosave: "off", appearance: "dark", showInspector: true, showBottomPanel: true, desktop, nativeAppMenu });
    assert.deepEqual(blockConformance({ blocks: BLOCKS, environment: ENVIRONMENT, catalog, menus, settingsPages: settingsPages() }), []);
  }
});

test("LabForge's own commands follow the shell's help notation and wording", () => {
  assert.deepEqual(catalogProblems(catalog), []);
});

test("every command is in exactly one help group, in menu order with Console last", () => {
  const grouped = catalog.groups.flatMap(([, names]) => [...names]);
  assert.deepEqual([...grouped].sort(), catalog.commands.map(command => command.name).sort());
  assert.deepEqual(catalog.groups.map(([group]) => group), ["File", "Edit", "View", "Editor", "Document", "Help", "Plots and tables", "Console"]);
});

test("Settings › Editing ends with LabForge's LaTeX options, and General has Plot colours", () => {
  const pages = settingsPages();
  const editing = pages.find(page => page.id === "editing")!;
  assert.equal(editing.sections.at(-1)?.title, "LaTeX");
  const general = pages.find(page => page.id === "general")!;
  assert.ok(general.sections.some(section => section.rows.some(row => "label" in row && row.label === "Plot colours")));
  assert.ok(general.sections.some(section => section.title === "New reports" && section.rows.some(row => "label" in row && row.label === "Reference style")));
});
