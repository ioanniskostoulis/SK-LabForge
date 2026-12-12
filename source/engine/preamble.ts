// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The preamble of main.tex: everything between the class line and the main writing section, where a report's
// settings (`\labforgesetup`) and its own commands live. No Node imports, so the renderer and the engine share it.

const classLine = /\\documentclass\s*(?:\[[^\]]*\])?\s*\{\.?labforge\}/;
const marker = /^[ \t]*%[ \t]*Main writing section\b/im;
const rule = /^[ \t]*%[ \t]*={8,}[ \t]*$/;

/** main.tex of a new plain LaTeX file: no LabForge class, so the writer chooses the class and the packages. */
export const plainMainTex = "\\documentclass{article}\n\n\\begin{document}\n\n\n\n\\end{document}\n";

/** Where the preamble starts (the end of the class line) and ends (just before the rule above the main writing section, else before `\begin{document}`). `null` when main.tex has no class line. */
export function preambleRange(text: string): { from: number; to: number } | null {
  let from = -1;
  let offset = 0;
  for (const line of text.split("\n")) {
    const match = classLine.exec(line.replace(/(^|[^\\])%.*$/, "$1"));
    if (match) { from = offset + match.index + match[0].length; break; }
    offset += line.length + 1;
  }
  if (from < 0) return null;
  const lines = text.split("\n");
  const starts: number[] = [];
  let at = 0;
  for (const line of lines) { starts.push(at); at += line.length + 1; }
  let to = text.length;
  const begin = /^[ \t]*\\begin\{document\}/m.exec(text.slice(from));
  if (begin) to = from + begin.index;
  const section = marker.exec(text.slice(from));
  if (section) {
    const sectionLine = starts.findIndex((start, index) => start <= from + section.index && (index + 1 === starts.length || starts[index + 1] > from + section.index));
    to = sectionLine > 0 && rule.test(lines[sectionLine - 1]) ? starts[sectionLine - 1] : starts[sectionLine];
  }
  return to >= from ? { from, to } : { from, to: from };
}

/** The text of the preamble without the class line, or an empty string. */
export function preambleText(text: string): string {
  const range = preambleRange(text);
  return range ? text.slice(range.from, range.to) : "";
}

/**
 * main.tex of a new report that starts with these plot colours: `black` is the class default and leaves the text as it
 * is; any other id (a palette the class holds) sets `plot-colors = <id>` in the preamble, as `setupKey` does.
 */
export function withPlotColors(text: string, colors: string | undefined): string {
  if (!colors || colors === "black" || !/^[a-z][a-z0-9-]*$/.test(colors)) return text;
  return setupKey(text, "plot-colors", colors) ?? text;
}

const setupBlock = /\\labforgesetup\s*\{([^{}]*)\}/g;
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Sets one `\labforgesetup` key in the preamble of main.tex. The key is changed where it is written (the last
 * `\labforgesetup{…}` that has it); else it is added to the last `\labforgesetup{…}` there is, in that block's layout
 * (one line, or one key per line); only a preamble with no `\labforgesetup` gets a new line at its end. Comments are
 * not read. `null` when main.tex has no class line.
 */
export function setupKey(text: string, key: string, value: string): string | null {
  const range = preambleRange(text);
  if (!range) return null;
  const preamble = text.slice(range.from, range.to);
  // The same text with each comment blanked, so offsets match and nothing in a comment is taken for a setting.
  const code = preamble.split("\n").map(line => line.replace(/(^|[^\\])(%.*)$/, (_all, head: string, comment: string) => head + " ".repeat(comment.length))).join("\n");
  const blocks = [...code.matchAll(setupBlock)].map(match => {
    const open = match.index! + match[0].indexOf("{") + 1;
    return { from: open, to: open + match[1].length, body: match[1] };
  });
  const edit = (from: number, to: number, insert: string) => `${text.slice(0, range.from + from)}${insert}${text.slice(range.from + to)}`;
  const assignment = new RegExp(`(^|[,\\s])${escape(key)}\\s*=\\s*([^,]*)`);
  for (const block of [...blocks].reverse()) {
    const found = assignment.exec(block.body);
    if (!found) continue;
    const start = block.from + found.index + found[0].length - found[2].length;
    return edit(start, start + found[2].trimEnd().length, value);
  }
  const last = blocks.at(-1);
  if (!last) return addToPreamble(text, `\\labforgesetup{${key} = ${value}}`)?.text ?? null;
  const core = last.body.trimEnd();
  const at = last.from + core.length;
  if (!core.trim()) return edit(last.from, last.to, `${key} = ${value}`);
  const lines = core.split("\n");
  // One key per line: the new key takes a line of its own, indented like the last.
  const piece = lines.length > 1 ? `\n${/^[ \t]*/.exec(lines.at(-1)!)![0]}${key} = ${value}` : ` ${key} = ${value}`;
  return edit(at, at, core.endsWith(",") ? `${piece},` : `,${piece}`);
}

/** `text` with `block` (one or more whole lines) added at the end of the preamble, set off by a blank line each side. Returns `null` when main.tex has no class line. */
export function addToPreamble(text: string, block: string): { text: string; at: number } | null {
  const range = preambleRange(text);
  if (!range) return null;
  const before = text.slice(0, range.to).replace(/[ \t\n]*$/, "");
  const after = text.slice(range.to).replace(/^\n*/, "");
  const insert = `${before}\n\n${block.replace(/\n*$/, "")}\n\n`;
  return { text: `${insert}${after}`, at: before.length + 2 };
}
