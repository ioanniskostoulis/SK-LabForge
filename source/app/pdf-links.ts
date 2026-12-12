// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The links of a PDF page: pdf.js reads them, and LabForge lays them over the page's text.

/** A link of a page: its box as pdf.js gives it (two corners in PDF space), and a web address or a place in the document. */
export interface PdfLink { rect: number[]; url: string | null; dest: string | unknown[] | null }

/** Addresses a report's PDF may open outside LabForge. */
export const isOutsideLink = (url: string): boolean => /^(https?:\/\/|mailto:)/i.test(url);

/** The links among a page's annotations that lead somewhere: a web or mail address, or a place in the document. */
export function pdfLinks(annotations: readonly any[]): PdfLink[] {
  return annotations.flatMap(item => {
    if (item?.subtype !== "Link" || !Array.isArray(item.rect)) return [];
    if (typeof item.url === "string") return isOutsideLink(item.url) ? [{ rect: item.rect, url: item.url, dest: null }] : [];
    return item.dest ? [{ rect: item.rect, url: null, dest: item.dest }] : [];
  });
}

/** The left and top a resolved destination names, in PDF space; null where it leaves them to the viewer. */
export function destinationPoint(dest: readonly any[]): { x: number | null; y: number | null } {
  const number = (value: unknown) => (typeof value === "number" ? value : null);
  switch (dest[1]?.name) {
    case "XYZ": return { x: number(dest[2]), y: number(dest[3]) };
    case "FitH": case "FitBH": return { x: null, y: number(dest[2]) };
    case "FitR": return { x: number(dest[2]), y: number(dest[5]) };
    default: return { x: null, y: null };
  }
}
