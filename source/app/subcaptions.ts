// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The one form the subcaption key takes: each text in its own braces, in an outer pair of braces,
// subcaption={{Before}, {After}}. The report class reads it the same way.

/** What the class and the editor say about any other form. */
export const subcaptionFormMessage = "subcaption needs each text in braces: subcaption={{Before}, {After}}.";

/** The index of the `}` that closes the `{` at `open`, or -1. */
export function closingBrace(text: string, open: number): number {
  let depth = 0;
  for (let index = open; index < text.length; index++) {
    const char = text[index];
    if (char === "\\") { index++; continue; }
    if (char === "{") depth++;
    else if (char === "}" && --depth === 0) return index;
  }
  return -1;
}

/**
 * The texts of a subcaption value (what follows `subcaption=`, with its outer braces): `{{Before}, {After}}` gives
 * `["Before", "After"]`, `{{}, {After}}` gives `["", "After"]`. Null when the value is any other form: texts not
 * in braces of their own, an empty item between commas, or no outer braces. An empty value `{}` has no texts.
 */
export function subcaptionItems(value: string): string[] | null {
  const text = value.trim();
  if (text[0] !== "{" || closingBrace(text, 0) !== text.length - 1) return null;
  const inner = text.slice(1, -1).trim();
  if (!inner) return [];
  const items: string[] = [];
  let at = 0;
  for (;;) {
    while (/\s/.test(inner[at] ?? "")) at++;
    if (inner[at] !== "{") return null;
    const close = closingBrace(inner, at);
    if (close < 0) return null;
    items.push(inner.slice(at + 1, close).trim());
    at = close + 1;
    while (/\s/.test(inner[at] ?? "")) at++;
    if (at >= inner.length) return items;
    if (inner[at] !== ",") return null;
    at++;
  }
}

/** The text for the subcaption key with one empty `{}` for each file listed in the command's braces, which `after` (the rest of the line after the caret, still inside the keys) shows when it is on the line; two otherwise. */
export function subcaptionSnippet(after: string): { insert: string; caret: number } {
  let depth = 0, files = 0;
  for (let index = 0; index < after.length; index++) {
    const char = after[index];
    if (char === "\\") { index++; continue; }
    if (char === "{") depth++;
    else if (char === "}") depth--;
    else if (char === "]" && depth === 0) {
      const list = /^\s*\{([^{}]*)\}/.exec(after.slice(index + 1));
      if (list) files = list[1].split(",").filter(file => file.trim()).length;
      break;
    }
  }
  const slots = Array.from({ length: Math.max(2, files) }, () => "{}").join(", ");
  return { insert: `subcaption={${slots}}`, caret: "subcaption={{".length };
}
