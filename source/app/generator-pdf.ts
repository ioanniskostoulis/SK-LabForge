// Licensed under the GNU General Public License v2 or later. See LICENSE.
// A built plot or table as the shell's preview takes a PDF: LabForge draws each page, since the shell has no PDF library.
// pdf.js's worker is set by pdf-viewer.ts, which the report's PDF view loads.
import { getDocument } from "pdfjs-dist";
import type { PdfPreview } from "forge-shell/app/preview-stage";

/** CSS px to a PDF point. */
const point = 96 / 72;

export async function pdfPages(bytes: Uint8Array): Promise<PdfPreview> {
  // pdf.js may take over the bytes it is given, so it gets a copy.
  const task = getDocument({ data: bytes.slice() });
  try {
    const document = await task.promise;
    const pages: { width: number; height: number }[] = [];
    for (let number = 1; number <= document.numPages; number++) {
      const { width, height } = (await document.getPage(number)).getViewport({ scale: point });
      pages.push({ width, height });
    }
    return { kind: "pdf", pages, close: () => { void task.destroy(); },
      draw: async (number, canvas, scale) => {
        const page = await document.getPage(number);
        const viewport = page.getViewport({ scale: scale * point });
        canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
        await page.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport }).promise;
      } };
  } catch (error) { void task.destroy(); throw error; }
}
