// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The Settings of LabForge, apart from the page, so tests/app/conformance.ts checks them against the shell's blocks. The
// shell brings every standard page and row (General, Editor, Terminal, Health, Updates) for the editor environment and
// the declared blocks; LabForge adds its Files and LaTeX options by definition only (forge-shell/app/settings-block).
import { defineSettings } from "forge-shell/app/settings-block";
import { APP_COMMANDS, BLOCKS, ENVIRONMENT } from "./commands";
import { PAPER_SIZE, settingChoice } from "forge-shell/app/standard-fields";
import { bibStyles, classDefaults } from "./document-class";
import { latexEditorDefaults, latexToggles, type LatexEditorOptions } from "./editor-settings";

/** What LabForge's own rows read and change; main.ts connects it to the stored preferences. */
export const settingsHost: {
  latex(): LatexEditorOptions;
  setLatex(change: Partial<LatexEditorOptions>): void;
  showHidden(): boolean;
  setShowHidden(show: boolean): void;
  bibStyle(): string;
  setBibStyle(style: string): void;
  paperSize(): string;
  setPaperSize(size: string): void;
} = {
  latex: () => latexEditorDefaults, setLatex: () => {},
  showHidden: () => false, setShowHidden: () => {},
  bibStyle: () => classDefaults.bibStyle, setBibStyle: () => {},
  paperSize: () => classDefaults.paperSize, setPaperSize: () => {},
};

export const SETTINGS = defineSettings({
  environment: ENVIRONMENT, blocks: BLOCKS,
  items: {
    // Plot colours is the shell's Data colours row (createApp's dataPalette hook, main.ts).
    general: [{ name: "Files", items: [{
      type: "toggle", id: "hidden-files", name: "Show hidden files", tip: "Lists dot files such as .settings.tex and .labforge.cls in the inspector.", default: false,
      command: on => `files hidden ${on ? "on" : "off"}`, value: () => settingsHost.showHidden(), set: on => settingsHost.setShowHidden(on),
    }] }, { name: "New reports", items: [
      // The shell's Paper size field, as the Inspector's (inspector-parts.ts).
      settingChoice(PAPER_SIZE, { tip: "The paper of a new report. Each report keeps its own.", default: classDefaults.paperSize, command: null,
        value: () => settingsHost.paperSize(), set: size => settingsHost.setPaperSize(size) }), {
      type: "choice", id: "reference-style", name: "Reference style", tip: "How references look in a new report. Each report keeps its own.", default: classDefaults.bibStyle,
      options: bibStyles, shape: { kind: "fixed" }, command: null, value: () => settingsHost.bibStyle(), set: style => settingsHost.setBibStyle(style),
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
  // LabForge has no hover card: its hovers are the editor's tooltips.
  hide: ["hover-card"],
  commands: APP_COMMANDS,
});
