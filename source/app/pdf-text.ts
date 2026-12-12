// Licensed under the GNU General Public License v2 or later. See LICENSE.
/** A page's text as pdf.js reads it, its lines kept; marked-content items carry no text. */
export function pageText(items: readonly object[]): string {
  return items.map(item => "str" in item ? `${String(item.str)}${"hasEOL" in item && item.hasEOL ? "\n" : ""}` : "").join("").trimEnd();
}
