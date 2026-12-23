// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The Inspector of LabForge as the shell's parts (forge-shell/app/parts): Build, the report's settings, its Files and its
// Outline. Pure: it reads a plain `state` and calls `handlers`; main.ts builds both from its own state. Every row is a
// shell part.
import type { InspectorParts, RowPart } from "forge-shell/app/parts";
import { DOCUMENT_HEADING } from "forge-shell/app/inspector-presets";
import type { FileTreeSpec } from "forge-shell/app/controls";
import type { TreeFile } from "forge-shell/app/file-tree";
import type { EditorState } from "@codemirror/state";
import type { EditorHeading } from "forge-shell/app/editor-outline";
import { numberText } from "forge-shell/app/formats";
import type { ChoiceShape } from "forge-shell/app/select-control";
import { PAPER_SIZE, dropDownOf } from "forge-shell/app/standard-fields";
import { customPaper, fontSizes, lengthInMm, paperDimensions, paperLimits, paperSide, paperSizes, type PaperSide } from "./document-class";

/** What the Inspector shows now. */
export interface InspectorState {
  /** What the Inspector is drawn for (the report's id, `none`); the shell draws it again only when this changes. */
  key: string;
  /** A report is open. */
  hasReport: boolean;
  /** The open report is being built. */
  building: boolean;
  /** The open report has a built PDF. */
  hasPdf: boolean;
  /** The browser preview, which cannot build. */
  previewOnly: boolean;
  /** The system's file manager: `Finder` or `File Explorer`. */
  fileManager: string;
  /** The PDF builder: `xelatex` or `lualatex`. */
  builder: string;
  /** The PDF preview is shown. */
  pdfOpen: boolean;
  projectName: string;
  /** The class line's preset, language and font size, with the presets the report defines. */
  presetChoices: readonly (readonly [value: string, label: string])[];
  preset: string;
  language: string;
  fontsize: string;
  /** The class line's paper-size: a paper's name, or a width and a height. */
  paperSize: string;
  /** The report's class line has a preset, language and size to set (a report is open and main.tex has the class line). */
  classEditable: boolean;
  /** The class line's bibliography option. */
  bibliography: boolean;
  /** The class line's bib-style, and the choices (the offered styles, with the report's own when it is another). */
  bibStyle: string;
  bibStyles: readonly { id: string; name: string }[];
  /** The plot colours shown, and the choices (Black, then the palettes, with a fallback for a name that is none). */
  plotColours: string;
  plotChoices: readonly { value: string; label: string; colours: readonly string[] }[];
  /** The Files preference Show hidden files. */
  showHidden: boolean;
}

/** What the Inspector does. */
export interface InspectorHandlers {
  build(): void;
  cancelBuild(): void;
  openPdf(): void;
  /** Show main.pdf in the file manager. */
  revealPdf(): void;
  setBuilder(value: string): void;
  setPdfOpen(checked: boolean): void;
  /** Rename the report; false refuses the name and the field puts the last one back. */
  rename(name: string): boolean;
  newFile(): void;
  newFolder(): void;
  addFiles(): void;
  /** Set one option of the class line of main.tex. */
  setClass(patch: { preset?: string; language?: string; fontsize?: string; bibliography?: boolean; bibStyle?: string; paperSize?: string }): void;
  setPlotColours(value: string): void;
  setShowHidden(checked: boolean): void;
  /** The Files tree: the report's files and the spec (file-browser.ts fileTreeSpec with the report's selection and callbacks). */
  fileTree(): { files: readonly TreeFile[]; spec: FileTreeSpec };
  /** The headings of main.tex, for the Outline. */
  headings(state: EditorState): readonly EditorHeading[];
}

export const BUILDERS = [["xelatex", "XeLaTeX"], ["lualatex", "LuaLaTeX"]] as const;
const choice = (value: string, label: string, colours: readonly string[] = []) => ({ type: "choice" as const, value, label, colours });

export function inspectorParts(state: InspectorState, handlers: InspectorHandlers): InspectorParts {
  // While a build runs the same button cancels it: its label names what a click does next. A disabled button keeps its tip.
  const buildRows: RowPart[] = [
    { id: "build-actions", part: "buttons", buttons: [
      { label: state.building ? "Cancel" : "Build PDF", icon: null, kind: "primary", disabled: !state.hasReport || state.previewOnly, busy: null, row: [2, 1], width: "full",
        tip: state.previewOnly ? "Building needs the LabForge desktop app." : null,
        onClick: () => { if (state.building) handlers.cancelBuild(); else handlers.build(); } },
      { label: "Open PDF", icon: null, kind: "button", disabled: !state.hasPdf, busy: null, row: [2, 2], width: "full", tip: state.hasPdf ? null : "Build the PDF first.", onClick: () => handlers.openPdf() },
    ] },
    { id: "pdf-reveal", part: "buttons", buttons: [
      { label: `Show PDF in ${state.fileManager}`, icon: null, kind: "button", disabled: !state.hasPdf || state.previewOnly, busy: null, row: [1, 1], width: "full",
        tip: state.previewOnly ? `Showing files in ${state.fileManager} needs the LabForge desktop app.` : state.hasPdf ? null : "Build the PDF first.", onClick: () => handlers.revealPdf() },
    ] },
    { id: "builder", part: "dropdown", row: { label: "Builder", width: "fill", disabled: !state.hasReport },
      spec: { label: "PDF builder", value: state.builder, disabled: !state.hasReport, onChange: value => handlers.setBuilder(value), choices: BUILDERS.map(([value, label]) => choice(value, label)), shape: { kind: "fixed" } } },
    { id: "preview-pdf", part: "check", spec: { label: "Preview PDF", checked: state.pdfOpen, disabled: !state.hasReport, onChange: checked => handlers.setPdfOpen(checked) } },
  ];

  const off = !state.classEditable;
  const noReferences = off || !state.bibliography;
  const styleTip = !off && noReferences ? "Turn on Bibliography first." : "Sets bib-style= in the class line of main.tex: how references are cited and listed.";
  const classRow = (id: string, label: string, tip: string, value: string, choices: readonly (readonly [string, string])[], shape: ChoiceShape, change: (value: string) => void): RowPart =>
    ({ id, part: "dropdown", row: { label, width: "fill", disabled: off, tip },
      spec: { label, value, disabled: off, tip, onChange: change, choices: choices.map(([value, text]) => choice(value, text)), shape } });

  // A paper the class knows by name, or Custom with its width and height in two rows of their own.
  const named = paperSizes.find(paper => paper.id === state.paperSize.trim().toLowerCase());
  const page = paperDimensions(state.paperSize) ?? { width: paperSide(210), height: paperSide(297) };
  const side = (id: string, label: string, value: PaperSide, size: (next: PaperSide) => string): RowPart => ({ id, part: "value", spec: {
    label, type: "number+unit", value: value.mm, unit: "mm", shownIn: value.unit, editable: off ? "no" : "step", step: off ? null : 1, width: off ? null : "fill", disabled: off,
    tip: `Type millimetres, or another unit such as 17cm or ${numberText(6.5)}in.`, parse: lengthInMm,
    onCommit: off ? null : (next, unit) => {
      const length = Number(next);
      if (!(length >= paperLimits.min && length <= paperLimits.max)) return `Invalid paper size. Enter ${paperLimits.min} to ${paperLimits.max} mm.`;
      handlers.setClass({ paperSize: size(paperSide(length, unit)) });
      return true;
    } } });
  const customRows = named ? [] : [
    side("paper-width", "Paper width", page.width, width => customPaper(width, page.height)),
    side("paper-height", "Paper height", page.height, height => customPaper(page.width, height)),
  ];

  // The report's name is renamed here only (shell 1.5.5); a saved report keeps its .lfg file name.
  const projectRows: RowPart[] = [
    { id: "name", part: "value", spec: { label: "Name", type: "text", value: state.projectName, unit: null, editable: state.hasReport ? "rename" : "no", step: null,
      width: state.hasReport ? "fill" : null, disabled: !state.hasReport, tip: null,
      onCommit: state.hasReport ? value => handlers.rename(String(value)) : null } },
    classRow("preset", "Preset", "Sets preset= in the class line of main.tex.", state.preset, state.presetChoices, { kind: "fixed" }, value => handlers.setClass({ preset: value })),
    classRow("language", "Language", "Sets language= in the class line of main.tex.", state.language, [["greek", "Greek"], ["english", "English"]], { kind: "fixed" }, value => handlers.setClass({ language: value })),
    classRow("fontsize", "Font size", "Sets fontsize= in the class line of main.tex.", state.fontsize, fontSizes.map(size => [size, size.replace("pt", " pt")] as const),
      { kind: "natural", numeric: size => Number(size.replace("pt", "")) }, value => handlers.setClass({ fontsize: value })),
    // The shell's Paper size field, with Custom… last, which opens the two size rows.
    { id: "paper-size", part: "dropdown", row: { label: PAPER_SIZE.label, width: "fill", disabled: off, tip: "Sets paper-size= in the class line of main.tex." },
      spec: dropDownOf(PAPER_SIZE, { value: named?.id ?? "custom", disabled: off, tip: "Sets paper-size= in the class line of main.tex.", action: { id: "custom", name: "Custom…" },
        onChange: value => handlers.setClass({ paperSize: value === "custom" ? customPaper(page.width, page.height) : value }) }) },
    ...customRows,
    { id: "plot-colours", part: "dropdown", row: { label: "Plot colours", width: "fill", disabled: off, tip: "Sets plot-colors in the preamble of main.tex: black line styles, or a palette's colours in turn." },
      spec: { label: "Plot colours", value: state.plotColours, disabled: off, tip: "Sets plot-colors in the preamble of main.tex: black line styles, or a palette's colours in turn.",
        onChange: value => { if (value !== state.plotColours) handlers.setPlotColours(value); }, choices: state.plotChoices.map(item => choice(item.value, item.label, item.colours)), shape: { kind: "fixed" } } },
    { id: "bibliography", part: "check", spec: { label: "Bibliography", checked: state.bibliography, disabled: off, tip: "Sets bibliography in the class line of main.tex; biber then reads references.bib.",
      onChange: checked => handlers.setClass({ bibliography: checked }) } },
    { id: "bib-style", part: "dropdown", row: { label: "Reference style", width: "fill", disabled: noReferences, tip: styleTip },
      spec: { label: "Reference style", value: state.bibStyle, disabled: noReferences, tip: styleTip, onChange: value => handlers.setClass({ bibStyle: value }),
        choices: state.bibStyles.map(style => choice(style.id, style.name)), shape: { kind: "fixed" } } },
  ];

  const tree = handlers.fileTree();
  const filesRows: RowPart[] = [
    { id: "file-actions", part: "buttons", buttons: [
      { label: "New file", icon: null, kind: "button", disabled: !state.hasReport, busy: null, row: [3, 1], width: "full", tip: state.hasReport ? null : "Open a report first.", onClick: () => handlers.newFile() },
      { label: "New folder", icon: null, kind: "button", disabled: !state.hasReport, busy: null, row: [3, 2], width: "full", tip: state.hasReport ? null : "Open a report first.", onClick: () => handlers.newFolder() },
      { label: "Add files…", icon: null, kind: "button", disabled: !state.hasReport, busy: null, row: [3, 3], width: "full", tip: state.hasReport ? "Copies files into the report." : "Open a report first.", onClick: () => handlers.addFiles() },
    ] },
    // The same preference as Settings › Files, View › Show hidden files and `files hidden on|off`; under the buttons, above the tree.
    { id: "show-hidden", part: "check", spec: { label: "Show hidden files", checked: state.showHidden, disabled: !state.hasReport, tip: "Lists dot files such as .settings.tex and .labforge.cls.",
      onChange: checked => handlers.setShowHidden(checked) } },
    { id: "file-tree", part: "tree", files: tree.files, spec: tree.spec, noun: "files" },
  ];

  // The headings of main.tex; the part's extension (app.inspectorPart("outline")) keeps the list current in the editor.
  const outlineRows: RowPart[] = [
    { id: "outline", part: "outline", spec: { headings: handlers.headings, noun: "sections" } },
  ];

  return {
    key: state.key,
    sections: [
      { key: "build", title: "Build", place: "workspace", rows: buildRows },
      { key: "project", title: DOCUMENT_HEADING, place: "document", rows: projectRows },
      { key: "files", title: "Files", place: "content", rows: filesRows },
      { key: "outline", title: "Outline", place: "content", rows: outlineRows },
    ],
  };
}
