// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The Help dialogs come from the shell (forge-shell/app/about); LabForge adds its About section, the works it includes
// beyond the shared ones, and Help › Writing helper, all as Help sections (heading and text).
import { SHARED_WORKS, showAbout as sharedAbout, showHelp, showLicenses as sharedLicenses, type HelpSection, type IncludedWork, type InfoOptions } from "forge-shell/app/about";
import { frameworkCommands } from "./framework-commands";
import { classOptionRows, settingRows, type SettingRow } from "./settings-reference";

/** Third-party work bundled with the desktop app beyond the shell's shared works, as listed in NOTICE.md. */
const INCLUDED: readonly IncludedWork[] = [
  ["SheetJS CE", "reads spreadsheet files; Apache License 2.0", "https://sheetjs.com/"],
  ["PDF.js", "draws the in-app PDF preview; Apache License 2.0", "https://mozilla.github.io/pdf.js/"],
  ["CodeMirror", "the LaTeX source editor, with Lezer and its helpers; MIT", "https://codemirror.net/"],
  ["codemirror-minimap", "the optional editor minimap, by Brady Madden (Replit); MIT", "https://github.com/replit/codemirror-minimap"],
  ["KaTeX", "draws the formula preview; MIT", "https://katex.org/"],
];

/** The shell writes the overview, the trademark line and the license; LabForge adds what it needs installed. */
export function showAbout(info: InfoOptions): void {
  sharedAbout(info, [{ heading: "TeX", text: "LabForge compiles reports with an installed TeX distribution. XeLaTeX, biber, latexmk and document fonts are not bundled." }]);
}

/** LabForge's own license, the shared and LabForge's included works, then the full GPL text. */
export function showLicenses(info: InfoOptions): Promise<void> {
  return sharedLicenses(info, [...SHARED_WORKS, ...INCLUDED]);
}

/** A numbered row of a Help section: the key in the mono face, then what it does. */
const row = (key: string, what: string) => `- \`${key}\` ${what}`;
const settings = (rows: readonly SettingRow[]) => rows.map(item => row(item.key, `${item.what} Takes ${item.takes}. Default ${item.initial}.`)).join("\n");

/** Class options, \\labforgesetup keys and LabForge commands for Help › Writing helper. */
export function writingHelperSections(): HelpSection[] {
  return [
    { heading: "Class options", text: `Written in \`\\documentclass[…]{.labforge}\`, or chosen in the inspector.\n\n${settings(classOptionRows)}` },
    { heading: "Settings", text: `The class supplies baseline values. Define styles with \`\\labforgepreset{name}{key=value, …}\` in .settings.tex; select one with preset= in main.tex.\n\n${settings(settingRows)}` },
    { heading: "Commands", text: `LabForge's own commands. Keys go in square brackets before the braces.\n\n${frameworkCommands.map(command => row(command.syntax, `${command.description}${command.keys.length ? `. Keys: ${command.keys.join(", ")}` : ""}.`)).join("\n")}` },
    { heading: "Reference labels", text: ["Use a label with `\\myref` for its kind and number, or with `\\ref` for numbers alone. Both commands accept comma-separated labels.", "",
      row("fig:<path>", "A numbered image from \\myfigure, such as fig:setup/photo."),
      row("plot:<path>", "A numbered plot from \\myplot, such as plot:absorbance. Plots use the Figure name."),
      row("tab:<path>", "A numbered table from \\mytable, such as tab:yields."),
      row("<label>[1]", "A part of figures or plots set side by side, such as fig:setup[2] for Figure 3b."),
      row("label=<name>", "A formula, reaction or section label, such as equilibrium, formation or intro. Formula rows also accept name[1], name[2] and so on."),
    ].join("\n") },
  ];
}

export function showWritingHelper(info: InfoOptions): void {
  showHelp(info, "Writing helper", writingHelperSections());
}
