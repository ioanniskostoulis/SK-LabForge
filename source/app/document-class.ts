// Licensed under the GNU General Public License v2 or later. See LICENSE.
// Reads and rewrites the options of the `\documentclass[…]{.labforge}` line in main.tex, which the
// Builder section and the Terminal's document commands edit. Other options and their order are kept.

export const presets = ["default", "report", "thesis"] as const;
export const languages = ["greek", "english"] as const;
/** The sizes of extarticle, the class that labforge builds on. */
export const fontSizes = ["8pt", "9pt", "10pt", "11pt", "12pt", "14pt", "17pt", "20pt"] as const;

/** The papers `paper-size` knows by name, width and height in millimetres. */
export const paperSizes: readonly { id: string; name: string; width: number; height: number }[] = [
  { id: "a3", name: "A3", width: 297, height: 420 }, { id: "a4", name: "A4", width: 210, height: 297 },
  { id: "a5", name: "A5", width: 148, height: 210 }, { id: "a6", name: "A6", width: 105, height: 148 },
  { id: "b4", name: "B4", width: 250, height: 353 }, { id: "b5", name: "B5", width: 176, height: 250 },
  { id: "letter", name: "Letter", width: 215.9, height: 279.4 }, { id: "legal", name: "Legal", width: 215.9, height: 355.6 },
];
/** The shortest and longest side a custom paper takes in the Inspector, in millimetres. */
export const paperLimits = { min: 50, max: 2000 } as const;
const millimetres: Record<string, number> = { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72.27 };

/** A typed length in millimetres (`170`, `17cm`, `6.5 in`), or null when it is not one. No unit means millimetres. */
export function lengthInMm(text: string): number | null {
  const match = /^\s*(\d+(?:[.,]\d*)?|[.,]\d+)\s*(mm|cm|in|pt)?\s*$/i.exec(text);
  return match ? Math.round(Number(match[1].replace(",", ".")) * millimetres[(match[2] ?? "mm").toLowerCase()] * 100) / 100 : null;
}
/** The width and height a `paper-size` value stands for, in millimetres, or null when the class would refuse it. */
export function paperDimensions(value: string): { width: number; height: number } | null {
  const named = paperSizes.find(paper => paper.id === value.trim().toLowerCase());
  if (named) return { width: named.width, height: named.height };
  const sides = value.toLowerCase().split("x").map(side => /[a-z]\s*$/.test(side) && !side.includes(",") ? lengthInMm(side) : null);
  return sides.length === 2 && sides[0] && sides[1] ? { width: sides[0], height: sides[1] } : null;
}
/** A custom paper as `paper-size` takes it. */
export const customPaper = (width: number, height: number): string => `${width}mm x ${height}mm`;

export type ClassOptions = { preset: string; language: string; fontsize: string; bibliography: boolean; bibStyle: string; paperSize: string };
/** The class's own defaults, used when an option is left out of the line. */
export const classDefaults: ClassOptions = { preset: "default", language: "greek", fontsize: "10pt", bibliography: false, bibStyle: "numeric", paperSize: "a4" };
/** The reference styles the Inspector and Settings offer; `bib-style` also takes any other installed biblatex style. */
export const bibStyles: readonly { id: string; name: string }[] = [
  { id: "numeric", name: "Numbered" }, { id: "harvard", name: "Harvard" }, { id: "apa", name: "APA" },
  { id: "ieee", name: "IEEE" }, { id: "chem-acs", name: "ACS" }, { id: "chem-rsc", name: "RSC" },
];

/** Names declared by a report's .settings.tex, in file order. Comments do not define presets. */
export function presetNames(settings: string): string[] {
  const code = settings.split("\n").map(line => line.replace(/(^|[^\\])%.*$/, "$1")).join("\n");
  return [...new Set(["default", ...[...code.matchAll(/\\labforgepreset\s*\{\s*([a-zA-Z][a-zA-Z0-9_-]*)\s*\}\s*\{/g)].map(match => match[1])])];
}

/** The key list of one named style; empty when absent. Braced values may contain nested groups. */
export function presetValues(settings: string, name: string): string {
  const code = settings.split("\n").map(line => line.replace(/(^|[^\\])%.*$/, "$1")).join("\n");
  const open = new RegExp(`\\\\labforgepreset\\s*\\{\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\}\\s*\\{`, "g").exec(code);
  if (!open) return "";
  let depth = 1;
  const start = open.index + open[0].length;
  for (let index = start; index < code.length; index++) {
    if (code[index] === "{" && code[index - 1] !== "\\") depth++;
    if (code[index] === "}" && code[index - 1] !== "\\" && --depth === 0) return code.slice(start, index);
  }
  return "";
}

type Entry = { key: string; value: string | null };
type ClassLine = { from: number; to: number; className: string; entries: Entry[] };

const linePattern = /\\documentclass\s*(?:\[([^\]]*)\])?\s*\{(\.?labforge)\}/;

function findLine(text: string): ClassLine | null {
  // Only a class line outside a comment counts.
  let offset = 0;
  for (const line of text.split("\n")) {
    const code = line.replace(/(^|[^\\])%.*$/, "$1");
    const match = linePattern.exec(code);
    if (match) {
      const entries = (match[1] ?? "").split(",").map(part => part.trim()).filter(Boolean).map(part => {
        const equals = part.indexOf("=");
        return equals < 0 ? { key: part, value: null } : { key: part.slice(0, equals).trim(), value: part.slice(equals + 1).trim() };
      });
      return { from: offset + match.index, to: offset + match.index + match[0].length, className: match[2], entries };
    }
    offset += line.length + 1;
  }
  return null;
}

/** The options of main.tex's LabForge class line, or null when main.tex does not use the class. */
export function readClassOptions(text: string): ClassOptions | null {
  const line = findLine(text);
  if (!line) return null;
  const value = (key: string): string | undefined => line.entries.find(entry => entry.key === key)?.value ?? undefined;
  const bibliography = line.entries.find(entry => entry.key === "bibliography");
  return {
    preset: value("preset") === "none" ? "default" : value("preset") ?? classDefaults.preset,
    language: value("language") ?? classDefaults.language,
    fontsize: value("fontsize") ?? classDefaults.fontsize,
    bibliography: bibliography ? bibliography.value === null || bibliography.value === "true" : classDefaults.bibliography,
    bibStyle: value("bib-style") ?? classDefaults.bibStyle,
    paperSize: value("paper-size") ?? classDefaults.paperSize,
  };
}

/** The language a report is written in, from its class line. A plain LaTeX file names none, so it counts as English, never Greek. */
export function reportLanguage(text: string): "greek" | "english" {
  const options = readClassOptions(text);
  return !options || options.language === "english" ? "english" : "greek";
}

/** The change that applies `patch` to the class line, or null when there is no line or nothing changes. */
export function classLineChange(text: string, patch: Partial<ClassOptions>): { from: number; to: number; insert: string } | null {
  const line = findLine(text);
  if (!line) return null;
  const entries = line.entries.map(entry => ({ ...entry }));
  const set = (key: string, value: string, initial: string) => {
    const entry = entries.find(item => item.key === key);
    if (entry) entry.value = value;
    else if (value !== initial) entries.push({ key, value });
  };
  if (patch.preset !== undefined) set("preset", patch.preset, classDefaults.preset);
  if (patch.language !== undefined) set("language", patch.language, classDefaults.language);
  if (patch.fontsize !== undefined) set("fontsize", patch.fontsize, classDefaults.fontsize);
  if (patch.bibliography !== undefined) {
    const index = entries.findIndex(entry => entry.key === "bibliography");
    if (patch.bibliography) {
      if (index < 0) entries.push({ key: "bibliography", value: null });
      else entries[index].value = null;
    }
    else if (index >= 0) entries.splice(index, 1);
  }
  if (patch.bibStyle !== undefined) set("bib-style", patch.bibStyle, classDefaults.bibStyle);
  if (patch.paperSize !== undefined) set("paper-size", patch.paperSize, classDefaults.paperSize);
  const options = entries.map(entry => entry.value === null ? entry.key : `${entry.key}=${entry.value}`).join(", ");
  const insert = options ? `\\documentclass[${options}]{${line.className}}` : `\\documentclass{${line.className}}`;
  return insert === text.slice(line.from, line.to) ? null : { from: line.from, to: line.to, insert };
}

/** What Settings gives a new report's class line. */
export type StartOptions = { bibStyle?: string; paperSize?: string };
/** main.tex of a new report that starts with these options; the class's own defaults leave the text as it is. */
export function withStartOptions(text: string, start: StartOptions): string {
  const change = classLineChange(text, {
    ...(start.bibStyle && /^[a-z][a-z0-9-]*$/.test(start.bibStyle) ? { bibStyle: start.bibStyle } : {}),
    ...(start.paperSize && paperDimensions(start.paperSize) ? { paperSize: start.paperSize } : {}),
  });
  return change ? text.slice(0, change.from) + change.insert + text.slice(change.to) : text;
}
