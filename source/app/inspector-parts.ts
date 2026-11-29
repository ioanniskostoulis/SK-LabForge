// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The Inspector of LabForge as the shell's parts (forge-shell/app/parts): Build, the report's settings, its Files and its
// Outline. Pure: it reads a plain `state` and calls `handlers`; main.ts builds both from its own state. The rows the shell
// has no part for yet are `own` rows, each naming the shell defect that would replace it.
import type { InspectorParts, RowPart } from "forge-shell/app/parts";
import { DOCUMENT_HEADING, NO_FILES } from "forge-shell/app/inspector-presets";
import { createButton, createButtonRow, createNote, type ButtonSpec } from "forge-shell/app/controls";
import { setTip } from "forge-shell/app/tips";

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
  /** The Files preference Show hidden files. */
  showHidden: boolean;
  /** The Files tree lists nothing (with the hidden files as `showHidden` has them). */
  treeEmpty: boolean;
}

/** What the Inspector does, and the draws of its own rows. */
export interface InspectorHandlers {
  build(): void;
  cancelBuild(): void;
  openPdf(): void;
  setBuilder(value: string): void;
  setPdfOpen(checked: boolean): void;
  /** Rename the report; false refuses the name and the field puts the last one back. */
  rename(name: string): boolean;
  newFile(): void;
  newFolder(): void;
  addFiles(): void;
  /** The own rows: each builds what the shell has no part for (tooltips, OPEN-096) from the state. */
  drawPreset(state: InspectorState): HTMLElement;
  drawLanguage(state: InspectorState): HTMLElement;
  drawFontsize(state: InspectorState): HTMLElement;
  drawPlotColours(state: InspectorState): HTMLElement;
  drawBibliography(state: InspectorState): HTMLElement;
  drawShowHidden(state: InspectorState): HTMLElement;
  /** Draw the file tree into `list` (renderFileArea with the report's selection and callbacks). */
  fillFileArea(list: HTMLElement): void;
  /** The Outline's list, which the editor's outline keeps current. */
  outlineList: HTMLElement;
}

/** A row of buttons as the shell's buttons part draws it, each with its tooltip (null for none). */
function buttonRow(buttons: readonly (readonly [ButtonSpec, string | null])[]): HTMLElement {
  const elements = buttons.map(([spec, tip]) => {
    const button = createButton(spec);
    if (tip) setTip(button, tip);
    return button;
  });
  return createButtonRow(elements);
}

const BUILDERS = [["xelatex", "XeLaTeX"], ["lualatex", "LuaLaTeX"]] as const;

export function inspectorParts(state: InspectorState, handlers: InspectorHandlers): InspectorParts {
  // While a build runs the same button cancels it: its label names what a click does next.
  const buildRows: RowPart[] = [
    // The shell's button takes no tooltip, so the row is drawn with its builders and each disabled button says why.
    // app-owned: OPEN-096
    { id: "build-actions", part: "own", reason: "OPEN-096", draw: () => buttonRow([
      [{ label: state.building ? "Cancel" : "Build PDF", icon: null, kind: "primary", disabled: !state.hasReport || state.previewOnly, busy: null, row: [2, 1], width: "full",
        onClick: () => { if (state.building) handlers.cancelBuild(); else handlers.build(); } }, state.previewOnly ? "Building needs the LabForge desktop app." : null],
      [{ label: "Open PDF", icon: null, kind: "button", disabled: !state.hasPdf, busy: null, row: [2, 2], width: "full", onClick: () => handlers.openPdf() }, state.hasPdf ? null : "Build the PDF first."],
    ]) },
    { id: "builder", part: "dropdown", row: { label: "Builder", width: "fill", disabled: false },
      spec: { label: "PDF builder", value: state.builder, disabled: false, onChange: value => handlers.setBuilder(value),
        choices: BUILDERS.map(([value, label]) => ({ type: "choice" as const, value, label, colours: [] })) } },
    { id: "preview-pdf", part: "check", spec: { label: "Preview PDF", checked: state.pdfOpen, disabled: false, onChange: checked => handlers.setPdfOpen(checked) } },
  ];

  // The report's name is renamed here only (shell 1.5.5); a saved report keeps its .lfg file name.
  const projectRows: RowPart[] = [
    { id: "name", part: "value", spec: { label: "Name", type: "text", value: state.projectName, unit: null, editable: state.hasReport ? "rename" : "no", step: null,
      width: state.hasReport ? "fill" : null, disabled: !state.hasReport, tip: null,
      onCommit: state.hasReport ? value => handlers.rename(String(value)) : null } },
    // app-owned: OPEN-096
    { id: "preset", part: "own", reason: "OPEN-096", draw: () => handlers.drawPreset(state) },
    // app-owned: OPEN-096
    { id: "language", part: "own", reason: "OPEN-096", draw: () => handlers.drawLanguage(state) },
    // app-owned: OPEN-096
    { id: "fontsize", part: "own", reason: "OPEN-096", draw: () => handlers.drawFontsize(state) },
    // app-owned: OPEN-096
    { id: "plot-colours", part: "own", reason: "OPEN-096", draw: () => handlers.drawPlotColours(state) },
    // app-owned: OPEN-096
    { id: "bibliography", part: "own", reason: "OPEN-096", draw: () => handlers.drawBibliography(state) },
  ];

  const filesRows: RowPart[] = [
    // app-owned: OPEN-096
    { id: "file-actions", part: "own", reason: "OPEN-096", draw: () => buttonRow([
      [{ label: "New file", icon: null, kind: "button", disabled: !state.hasReport, busy: null, row: [3, 1], width: "full", onClick: () => handlers.newFile() }, state.hasReport ? null : "Open a report first."],
      [{ label: "New folder", icon: null, kind: "button", disabled: !state.hasReport, busy: null, row: [3, 2], width: "full", onClick: () => handlers.newFolder() }, state.hasReport ? null : "Open a report first."],
      [{ label: "Add files…", icon: null, kind: "button", disabled: !state.hasReport, busy: null, row: [3, 3], width: "full", onClick: () => handlers.addFiles() }, state.hasReport ? "Copies files into the report." : "Open a report first."],
    ]) },
    // The same preference as Settings › Files, View › Show hidden files and `files hidden on|off`; under the buttons, above the tree.
    // app-owned: OPEN-096
    { id: "show-hidden", part: "own", reason: "OPEN-096", draw: () => handlers.drawShowHidden(state) },
    // app-owned: OPEN-098
    { id: "file-tree", part: "own", reason: "OPEN-098", draw: () => {
      // The list and the empty note are the section's children, as the shell's Tree preset draws them.
      const holder = document.createElement("div");
      holder.style.display = "contents";
      const list = document.createElement("div");
      list.className = "file-list";
      const note = createNote({ kind: "empty", text: NO_FILES });
      list.hidden = state.treeEmpty;
      note.hidden = !state.treeEmpty;
      holder.append(list, note);
      handlers.fillFileArea(list);
      return holder;
    } },
  ];

  // The headings of main.tex; the list keeps itself current as the text and the caret change (editorOutline), and says
  // "No sections." itself while there are none.
  const outlineRows: RowPart[] = [
    // app-owned: OPEN-098
    { id: "outline", part: "own", reason: "OPEN-098", draw: () => handlers.outlineList },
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
