// Licensed under the GNU General Public License v2 or later. See LICENSE.
// What the shell's generator pane (forge-shell/app/generator-pane) needs from LabForge for Plots and Tables: the options,
// the code they write, the patch that keeps hand edits, the reading of hand-edited code and the preview build. No desktop
// calls of its own, so it is tested apart from the page.
import { RangeSet, StateField, type EditorState, type Extension } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import { type GeneratorField, type GeneratorGroup, type GeneratorRead, type GeneratorValues } from "forge-shell/app/generator-fields";
import { numberMarks, numberText, type NumberMarks } from "forge-shell/app/formats";
import type { GeneratorPaneHost } from "forge-shell/app/generator-pane";
import type { PdfPreview } from "forge-shell/app/preview-stage";
import { reindent, writePlot, type GeneratorSettings, type PlotSettings } from "../engine/generators";
import { customFunction, customPoints, formSettings, needsData, partsFor, plotFormDefaults, reformatSizes, sizeKeys, tableFormDefaults, type GeneratorKind, type PlotForm, type TableForm } from "./generator-form";
import { patchCode, type CodePart } from "./generator-patch";
import { readCode } from "./generator-read";

/** What a preview build of the desktop app gives back. */
export type PreviewResult = { pdf: Uint8Array | null; cached: boolean; error: string | null; diagnostics: string[] };

/** What the panes need from the application. */
export interface GeneratorApp {
  /** The desktop app builds previews and reads data files; the browser preview does neither. */
  readonly desktop: boolean;
  /** The shown report, or null. */
  project(): string | null;
  /** Spreadsheets beside the report file, by name, and those older reports keep in data/. */
  dataFiles(): string[];
  /** Asks for any spreadsheet; the name relative to the report file's folder, or null when cancelled. */
  pickSource(): Promise<string | null>;
  sheets(source: string): Promise<string[]>;
  code(settings: GeneratorSettings): Promise<string>;
  build(kind: GeneratorKind, code: string, keys: string): Promise<PreviewResult>;
  /** The built PDF as pages the shell's preview draws. */
  pages(pdf: Uint8Array): Promise<PdfPreview>;
  /** `keys` are the width and height for the line to write in main.tex. */
  save(kind: GeneratorKind, code: string, source: string | undefined, keys: string): Promise<void>;
  problem(text: string): void;
  tabSize(): number;
  /** The Code tile's language and the centre editor's options. */
  language: Extension;
  editorOptions: Extension;
  shares: Pick<GeneratorPaneHost, "optionsShare" | "saveOptionsShare" | "codeShare" | "saveCodeShare">;
}

/** Said in the Code and Preview tiles alike while no data file (or custom source) is chosen. */
const noDataText = "No spreadsheets. Save the report beside one, or choose another file.";
const settingsLine = /^% labforge (?:plot|table) \{.*\}$/;

/** The settings line is long JSON for LabForge to read back; the Code tile hides it. The text stays in the file. */
function settingsDecorations(state: EditorState): DecorationSet {
  return state.doc.lines > 1 && settingsLine.test(state.doc.line(1).text) ? RangeSet.of([Decoration.replace({ block: true }).range(0, state.doc.line(2).from)]) : Decoration.none;
}
const settingsHidden = StateField.define<DecorationSet>({
  create: settingsDecorations,
  update: (value, transaction) => transaction.docChanged ? settingsDecorations(transaction.state) : value,
  provide: field => [EditorView.decorations.from(field), EditorView.atomicRanges.of(view => view.state.field(field))],
});
/** Hides the settings line, and leaves it out of a copy, so the code pastes cleanly into main.tex or another file. */
const hideSettings: Extension = [settingsHidden, EditorView.clipboardOutputFilter.of(text => text.split("\n").filter(line => !settingsLine.test(line)).join("\n"))];

const isCustom = (source: string) => source === customFunction || source === customPoints;
/** The number format as one text, kept with a pane's values: the decimal mark, then the group mark. */
const marksText = ({ decimal, group }: NumberMarks): string => decimal + group;
const asForm = (values: GeneratorValues) => values as unknown as PlotForm & TableForm;
const keysOf = (kind: GeneratorKind, values: GeneratorValues): string => { const keys = sizeKeys(kind, asForm(values)); return typeof keys === "string" ? keys : ""; };

/** The host of one pane, with what the application tells it about reports. */
export interface GeneratorPaneParts {
  host: GeneratorPaneHost;
  /** True when the values name a source the report no longer offers; `fallback` is what then takes its place. */
  stale(values: GeneratorValues): boolean;
  fallback(): GeneratorValues;
  forget(project: string): void;
}

export function generatorPaneHost(kind: GeneratorKind, app: GeneratorApp, redraw: () => void): GeneratorPaneParts {
  /** Sheet names by report and file, and the spreadsheets each report chose from elsewhere. */
  const sheets = new Map<string, string[]>();
  const picked = new Map<string, string[]>();
  const sheetKey = (source: string) => `${app.project()}\n${source}`;
  const sources = (): string[] => {
    const files = app.dataFiles();
    return [...files, ...(picked.get(app.project() ?? "") ?? []).filter(file => !files.includes(file))];
  };
  const valid = (source: string): boolean => (kind === "plot" && isCustom(source)) || (source ? sources().includes(source) : !sources().length);
  /** Both panes start on the first spreadsheet, or on no data files when there is none. */
  const defaultSource = () => app.dataFiles()[0] ?? "";
  /** `sheetOf` is the source the sheet belongs to: a new source starts on Auto. */
  const fallback = (): GeneratorValues => ({ source: defaultSource(), sheet: "", sheetOf: defaultSource() });

  const sheetsOf = (source: string): string[] => {
    if (!source || isCustom(source) || !app.desktop) return [];
    const key = sheetKey(source), known = sheets.get(key);
    if (known) return known;
    sheets.set(key, []);
    void app.sheets(source).then(names => { sheets.set(key, names); redraw(); }, () => {});
    return [];
  };

  const form = (values: GeneratorValues): GeneratorGroup[] => {
    if (values.sheetOf !== values.source) { values.sheet = ""; values.sheetOf = values.source; }
    // Sizes typed before the number format changed are written in the new one.
    const before = String(values.numberMarks ?? ""), marks = marksText(numberMarks());
    if (before && before !== marks) reformatSizes(values, { decimal: before[0] as NumberMarks["decimal"], group: before.slice(1) });
    values.numberMarks = marks;
    const source = String(values.source), idle = !source;
    // Each field names the parts of the code it writes; the rest of the code stays as the user left it.
    const owned = (field: GeneratorField): GeneratorField => ({ ...field, owns: partsFor(kind, field.key) });
    const group = (title: string, fields: GeneratorField[]): GeneratorGroup => ({ title, fields: fields.map(owned) });
    // A spreadsheet lists Source, Sheet, Range; a plot's custom function or points replace Sheet and Range.
    // Every empty field says what it does when empty, in one word: Auto for what the class or the data decides, None for nothing.
    const text = (key: string, label: string, tip: string, placeholder = "None", disabled = false): GeneratorField => ({ kind: "text", key, label, tip, placeholder, disabled });
    const check = (key: string, label: string, tip: string): GeneratorField => ({ kind: "check", key, label, tip });
    const files = sources();
    const choices: [string, string][] = files.length ? files.map(file => [file, file]) : [["", "No spreadsheets"]];
    if (kind === "plot") choices.push([customFunction, "Function"], [customPoints, "Points"]);
    // The spreadsheets by name, then a function or points typed here, a line between them (DEF-203); Other file… comes last.
    // Only a plot offers a function or points, and a shape may name only values its list offers.
    const sheets = { values: choices.map(([value]) => value).filter(value => value !== customFunction && value !== customPoints) };
    const sourceField: GeneratorField = { kind: "select", key: "source", label: "Source", choices,
      shape: { kind: "names", groups: kind === "plot" ? [sheets, { kind: "fixed", values: [customFunction, customPoints] }] : [sheets] },
      tip: kind === "plot" ? "The data to plot: a spreadsheet beside the report file or another one you choose, or a function or points typed here." : "The spreadsheet to read: one beside the report file, or another you choose.",
      ...(app.desktop ? { browse: { label: "Other file…", choose: async () => {
        const project = app.project() ?? "";
        const file = await app.pickSource();
        if (file && !(picked.get(project) ?? []).includes(file)) picked.set(project, [...(picked.get(project) ?? []), file]);
        return file;
      } } } : {}) };
    const names = sheetsOf(source);
    const sheetField: GeneratorField = { kind: "select", key: "sheet", label: "Sheet", tip: "The sheet to read, where Auto is the first sheet.",
      choices: [...names.map(name => [name, name] as [string, string]), ["", "Auto"]], disabled: idle || !names.length, shape: { kind: "own", groups: [{ values: names }] } };
    const range = (tip: string) => text("range", "Range", tip, "", idle);
    const width = text("width", "Width", `A fraction of the column, such as ${numberText(0.8)}, or a length such as ${numberText(8.5)}cm; Auto is the full column.`, "Auto");
    if (kind === "table") return [
      group("Data", [sourceField, sheetField, range("The cells to read, such as A1:C10.")]),
      group("Size", [width, { kind: "number", key: "spread", label: "Row height", tip: `The line spread of the rows, such as ${numberText(1.2)}, where Auto follows the report.`, min: 0.5, max: 4, auto: "Auto" }]),
      group("Format", [text("align", "Alignment", "One letter per column, l, c or r, each with an optional width such as c[2]; Auto follows the data file.", "Auto"),
        check("header", "Header row", "The first row of the range is the table header."),
        { kind: "select", key: "headerAlign", label: "Header alignment", tip: "Where the other headings sit when one wraps onto more lines: on its first line, halfway or on its last. Auto follows the report.",
          choices: [["", "Auto"], ["top", "Top"], ["middle", "Middle"], ["bottom", "Bottom"]] },
        check("smart", "Smart formatting", "Writes formulas, units and symbols as TeX, such as H2O as \\ce{H2O}.")]),
    ];
    const data: GeneratorField[] = [sourceField];
    if (source === customFunction) data.push(
      text("expression", "Expression", "A pgfplots expression in x, such as 0.2*x^2 or sin(deg(x))."),
      text("domain", "Domain", "From and to, such as 0:10."));
    else if (source === customPoints) data.push({ kind: "area", key: "points", label: "Points", rows: 3, tip: "Points as x,y separated by spaces, such as 0,0 1,2." });
    else data.push(sheetField, range("The cells to read, with x in the first column and a series in each further one, such as A1:C20."));
    const spreadsheet = !isCustom(source);
    return [
      group("Data", data),
      group("Size", [width, text("height", "Height", "A length, such as 6cm; Auto keeps the class's proportion.", "Auto")]),
      group("Format", [
        text("legend", "Legend", spreadsheet ? "Series names separated by commas; Auto uses the header row." : "The legend entry; None leaves it out.", spreadsheet ? "Auto" : "None"),
        text("xlabel", "X label", "The x axis label, with its unit, such as Time (s).", "None"),
        text("ylabel", "Y label", "The y axis label, with its unit, such as Voltage (V).", "None"),
        check("grid", "Grid", "Lines at the major ticks; writes grid=major."),
        check("xlog", "Log x", "A logarithmic x axis; writes xmode=log."),
        check("ylog", "Log y", "A logarithmic y axis; writes ymode=log.")]),
    ];
  };

  const host: GeneratorPaneHost = {
    noun: kind,
    // A plot fits whole inside the tile; a table fits its width from the top and is scrolled, since it can run long.
    fit: kind === "plot" ? "contain" : "width",
    defaults: () => ({ ...(kind === "plot" ? plotFormDefaults : tableFormDefaults), ...fallback() }),
    form,
    idle: values => values.source ? null : noDataText,
    code: async values => {
      const settings = formSettings(kind, asForm(values));
      if (typeof settings === "string") throw new Error(settings);
      if (needsData(settings) && !app.desktop) throw new Error("Data files are read in the LabForge desktop app.");
      const text = needsData(settings) ? await app.code(settings) : writePlot(settings as PlotSettings);
      // Code is indented in the editor's tab size.
      return reindent(text, " ".repeat(app.tabSize()));
    },
    // The settings line is always kept current.
    rewrite: (current, fresh, parts) => patchCode(current, fresh, ["settings", ...parts as CodePart[]]),
    read: (code, values): GeneratorRead => {
      const read: Record<string, string | boolean | undefined> = { ...readCode(kind, code) };
      // A data file the report does not have cannot be chosen.
      if (typeof read.source === "string" && !valid(read.source)) { delete read.source; delete read.sheet; delete read.range; }
      return { ...read, sheetOf: read.source ?? values.sheetOf };
    },
    ...(app.desktop ? {
      build: async (code, values) => {
        const result = await app.build(kind, code, keysOf(kind, values));
        return result.pdf ? { preview: await app.pages(result.pdf), error: null } : { preview: null, error: result.error };
      },
      save: (code, values) => {
        const settings = formSettings(kind, asForm(values));
        const source = typeof settings === "string" ? undefined : settings.kind === "table" ? settings.source : settings.series.find(series => series.type === "data" || series.type === "range")?.source;
        return app.save(kind, code, source, keysOf(kind, values));
      },
    } satisfies Partial<GeneratorPaneHost> : {}),
    previewNote: "Previews are built in the LabForge desktop app.",
    saveTip: `Save this code as a new file in ${kind}s/.`,
    problem: text => app.problem(text),
    ...app.shares,
    language: [app.language, hideSettings],
    hiddenLine: line => settingsLine.test(line),
    editorOptions: app.editorOptions,
  };

  return {
    host, fallback,
    stale: values => !valid(String(values.source ?? "")),
    forget: project => { picked.delete(project); for (const key of [...sheets.keys()]) if (key.startsWith(`${project}\n`)) sheets.delete(key); },
  };
}
