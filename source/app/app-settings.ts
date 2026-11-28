// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The Settings of LabForge, apart from the page, so tests/app/conformance.ts checks them against the shell's blocks. The
// shell brings every standard page and row (General, Editor, Terminal, Health, Updates) for the editor environment and
// the declared blocks; LabForge adds its plot colours and its LaTeX options by definition only (forge-shell/app/settings-block).
import { defineSettings } from "forge-shell/app/settings-block";
import { APP_COMMANDS, BLOCKS, ENVIRONMENT } from "./commands";
import { latexEditorDefaults, latexToggles, type LatexEditorOptions } from "./editor-settings";
import { dataPaletteRow } from "forge-shell/app/colour-palettes";
import type { SettingRow } from "forge-shell/app/settings-dialog";
import { plotPaletteRow } from "./generator-commands";

/** What LabForge's own rows read and change; main.ts connects it to the stored preferences. */
export const settingsHost: {
  latex(): LatexEditorOptions;
  setLatex(change: Partial<LatexEditorOptions>): void;
  plotColours(): string;
  setPlotColours(id: string): void;
  showHidden(): boolean;
  setShowHidden(show: boolean): void;
} = {
  latex: () => latexEditorDefaults, setLatex: () => {},
  plotColours: () => plotPaletteRow.default ?? "black", setPlotColours: () => {},
  showHidden: () => false, setShowHidden: () => {},
};

/**
 * Plot colours as the shell's palette row: each choice's swatches in its menu and the preview tiles across the page. Its
 * key is LabForge's own (plot-colours), since createApp keeps no data palette for the standard data-palette row
 * (DEF-036); the row the builder made is kept, so the shell still knows it as its own. When DEF-036 ships, LabForge
 * shows the standard row instead (dataPalette: plotPaletteRow in createApp) and drops this.
 */
function plotColoursRow(): SettingRow {
  const row = dataPaletteRow({ ...plotPaletteRow, value: () => settingsHost.plotColours(), set: id => settingsHost.setPlotColours(id) });
  (row as { key?: string }).key = "plot-colours";
  return row;
}

export const SETTINGS = defineSettings({
  environment: ENVIRONMENT, blocks: BLOCKS,
  items: {
    // The plot colours a new report starts with (Black for print, then the shell's sets); each report keeps its own.
    general: [{ name: "Plots", items: [{ type: "shell", row: plotColoursRow() }] }, { name: "Files", items: [{
      type: "toggle", id: "hidden-files", name: "Show hidden files", tip: "Lists dot files such as .settings.tex and .labforge.cls in the inspector.", default: false,
      command: on => `files hidden ${on ? "on" : "off"}`, value: () => settingsHost.showHidden(), set: on => settingsHost.setShowHidden(on),
    }] }],
    // LabForge's LaTeX options, after the shell's editor groups; each is also a command of its own (`mathpreview on`).
    editor: [{ name: "LaTeX", items: latexToggles.map(toggle => ({
      type: "toggle" as const, id: toggle.name, name: toggle.label, tip: toggle.tip, default: latexEditorDefaults[toggle.key],
      command: (on: boolean) => `${toggle.name} ${on ? "on" : "off"}`,
      value: () => settingsHost.latex()[toggle.key], set: (on: boolean) => settingsHost.setLatex({ [toggle.key]: on }),
    })) }],
    terminal: [],
  },
  pages: [],
  // The shell's own Data colours row needs a data palette in the frame's settings, which createApp does not keep
  // (DEF-036); LabForge's Plots row above is the same row. LabForge has no hover card: its hovers are the editor's tooltips.
  hide: ["hover-card", "data-colours"],
  commands: APP_COMMANDS,
});
