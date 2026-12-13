// Licensed under the GNU General Public License v2 or later. See LICENSE.
import { createBarButton } from "forge-shell/app/controls";
import { MAX_TIP_LENGTH, setTip } from "forge-shell/app/tips";
import { UI_ICONS } from "forge-shell/app/tool-icons";
import { createViewHeader } from "forge-shell/app/view-header";
import { GlobalWorkerOptions, TextLayer, getDocument, type PDFDocumentProxy, type PDFPageProxy } from "pdfjs-dist";
import { pageText } from "./pdf-text";
import { destinationPoint, pdfLinks } from "./pdf-links";
import { PreviewStage, type PdfPreview, type PdfViewState } from "forge-shell/app/preview-stage";
import { previewPlaces, type StatusPlaces } from "forge-shell/app/status-bar";

GlobalWorkerOptions.workerSrc = new URL("./pdf.worker.min.mjs", import.meta.url).href;
/** CSS px to a PDF point. */
const point = 96 / 72;
/** The line outlined where a link inside the PDF leads, in points. */
const LINK_LINE = 18;

/** The report's PDF in the right tile, on the shell's PreviewStage; the view is kept per report by the caller. */
export class PdfViewer {
  private onChange: ((view: PdfViewState) => void) | null = null;
  /** ⌘-click on the PDF: find the source of that spot. */
  onSource: ((page: number, x: number, y: number) => void) | null = null;
  /** The page or the zoom changed: the status bar shows both. */
  onPlaces: (() => void) | null = null;
  private readonly stage: PreviewStage;
  private readonly element: HTMLElement;
  private readonly empty: HTMLElement;
  private readonly readout: HTMLElement;
  private readonly previous: HTMLButtonElement;
  private readonly next: HTMLButtonElement;
  private readonly fit: HTMLButtonElement;
  private document: PDFDocumentProxy | null = null;
  /** The text of every page, once Select all has asked for it; the stage only lays text over the pages near the view. */
  private text: string | null = null;

  constructor(onClose: () => void) {
    // The shell's view header, as on the files beside main.tex; it is also the handle that drags the view.
    const head = createViewHeader({ title: "PDF", closeLabel: "Close PDF preview", onClose, actions: [
      { icon: UI_ICONS.chevronLeft, label: "Previous PDF page", run: () => this.stage.goToPage(this.stage.page() - 1) },
      { icon: UI_ICONS.chevronRight, label: "Next PDF page", run: () => this.stage.goToPage(this.stage.page() + 1) },
    ] });
    head.classList.add("side-view-head");
    const [previous, next] = head.querySelectorAll<HTMLButtonElement>(".view-action");
    previous.id = "pdf-prev"; next.id = "pdf-next";
    const note = (id: string, role: string) => { const node = document.createElement("span"); node.id = id; node.setAttribute(role === "status" ? "role" : "aria-live", role); return node; };
    const state = note("pdf-build-state", "status");
    state.hidden = true;
    this.fit = createBarButton({ label: "Fit", kind: "button", disabled: true, tip: "Fit the page width.", onClick: () => this.stage.fit() });
    this.readout = note("pdf-readout", "polite");
    head.querySelector(".view-space")!.before(state);
    previous.before(this.readout, this.fit);
    document.getElementById("pdf-tile")!.prepend(head);
    this.previous = previous; this.next = next;
    const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
    this.element = find("pdf-stage");
    this.empty = find("pdf-empty");
    // The shell draws the tips, in the app's appearance.
    setTip(this.previous, "Previous page."); setTip(this.next, "Next page.");
    this.stage = new PreviewStage(this.element, {
      mode: () => "width",
      changed: () => this.updateControls(),
      failed: error => { this.empty.textContent = `Could not display PDF: ${String(error)}`; this.empty.hidden = false; },
    });
    document.addEventListener("copy", event => {
      if (this.text === null || !event.clipboardData || !this.allSelected()) return;
      event.preventDefault();
      event.clipboardData.setData("text/plain", this.text);
    });
  }

  /** The page in view and the zoom, for the status bar. */
  places(): StatusPlaces { return previewPlaces(this.stage); }

  /** Scroll to a box of a page, in points, and outline it for a moment. */
  reveal(page: number, left: number, top: number, width: number, height: number): void { this.stage.reveal(page, { x: left, y: top, w: width, h: height }, { mode: "always" }); }
  /** Keep a box in view, moving only when it is out of sight. */
  follow(page: number, left: number, top: number, width: number, height: number): void { this.stage.reveal(page, { x: left, y: top, w: width, h: height }, { mode: "if-hidden" }); }

  /** Select the PDF's text and nothing else; pages drawn later join the selection, and Copy takes every page. */
  selectAll(): void {
    const pages = this.element.querySelector(".preview-pdf"), document = this.document;
    if (!pages || !document) return;
    window.getSelection()?.selectAllChildren(pages);
    if (this.text === null) void this.readText(document).then(text => { if (this.document === document) this.text = text; }, () => {});
  }

  private async readText(document: PDFDocumentProxy): Promise<string> {
    const pages: string[] = [];
    for (let number = 1; number <= document.numPages; number++) pages.push(pageText((await (await document.getPage(number)).getTextContent()).items));
    return pages.join("\n");
  }

  /** Whether the selection is still the one Select all made. */
  private allSelected(): boolean {
    const pages = this.element.querySelector(".preview-pdf"), selection = window.getSelection();
    if (!pages || !selection?.rangeCount) return false;
    const range = selection.getRangeAt(0);
    return range.startContainer === pages && range.endContainer === pages && range.startOffset === 0 && range.endOffset === pages.childNodes.length;
  }

  close(): void {
    this.onChange = null;
    this.document = null; this.text = null;
    this.stage.clear();
    this.element.hidden = true;
    this.empty.textContent = "No PDF in this report yet. Build to preview it.";
    this.empty.hidden = false;
    this.updateControls();
  }

  async open(data: Uint8Array, view: PdfViewState | null, onChange: (view: PdfViewState) => void): Promise<void> {
    this.close();
    this.element.hidden = false;
    this.empty.hidden = true;
    try {
      await this.stage.show(await this.preview(data));
      if (view) this.stage.setPdfView(view);
      // Only now report view changes, so restoring and the first fit do not overwrite the saved view.
      this.onChange = onChange;
    } catch (error) {
      this.element.hidden = true;
      this.empty.textContent = `Could not display PDF: ${String(error)}`;
      this.empty.hidden = false;
      this.updateControls();
      throw error;
    }
  }

  /** The report's PDF as the stage takes it: pdf.js draws each page and its text layer; the stage lays the pages out, pans and zooms. */
  private async preview(bytes: Uint8Array): Promise<PdfPreview> {
    // pdf.js may take over the bytes it is given, so it gets a copy.
    const task = getDocument({ data: bytes.slice() });
    try {
      const document = await task.promise;
      this.document = document;
      const pages: { width: number; height: number }[] = [];
      for (let number = 1; number <= document.numPages; number++) {
        const { width, height } = (await document.getPage(number)).getViewport({ scale: point });
        pages.push({ width, height });
      }
      return { kind: "pdf", pages,
        draw: async (number, canvas, scale) => {
          const page = await document.getPage(number);
          const viewport = page.getViewport({ scale: scale * point });
          canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
          await page.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport }).promise;
        },
        drawText: async (number, container) => {
          const page = await document.getPage(number);
          await new TextLayer({ textContentSource: page.streamTextContent(), container, viewport: page.getViewport({ scale: point }) }).render();
          await this.addLinks(document, page, container);
        },
        onPointClick: at => this.onSource?.(at.page, at.x, at.y),
        onPageChange: () => this.updateControls(),
        onViewChange: () => { this.updateControls(); const view = this.stage.pdfView(); if (view) this.onChange?.(view); },
        close: () => { void task.destroy(); } };
    } catch (error) { void task.destroy(); throw error; }
  }

  /** Lay the page's links over its text, where the stage takes a press as the text's and does not pan. */
  private async addLinks(document: PDFDocumentProxy, page: PDFPageProxy, container: HTMLElement): Promise<void> {
    const viewport = page.getViewport({ scale: point });
    for (const { rect, url, dest } of pdfLinks(await page.getAnnotations())) {
      const [x1, y1] = viewport.convertToViewportPoint(rect[0], rect[1]), [x2, y2] = viewport.convertToViewportPoint(rect[2], rect[3]);
      const link = window.document.createElement("a");
      link.className = "pdf-link"; link.draggable = false;
      // Focus would scroll the stage, which moves its pages itself.
      link.tabIndex = -1;
      Object.assign(link.style, { left: `${Math.min(x1, x2)}px`, top: `${Math.min(y1, y2)}px`, width: `${Math.abs(x2 - x1)}px`, height: `${Math.abs(y2 - y1)}px` });
      // The desktop's window handler opens the address in the default browser or mail app.
      if (url) { link.href = url; link.target = "_blank"; link.rel = "noreferrer"; setTip(link, url.length > MAX_TIP_LENGTH ? `${url.slice(0, MAX_TIP_LENGTH - 1)}…` : url); }
      link.addEventListener("click", event => {
        // ⌘-click still finds the source of that spot.
        if (event.metaKey || event.ctrlKey) event.preventDefault();
        else if (dest) void this.followLink(document, dest);
      });
      container.append(link);
    }
  }

  /** Move to the place in the document a link leads to, and outline the line there. */
  private async followLink(document: PDFDocumentProxy, dest: string | unknown[]): Promise<void> {
    try {
      const place = typeof dest === "string" ? await document.getDestination(dest) : dest;
      if (!place) return;
      const number = typeof place[0] === "number" ? place[0] + 1 : await document.getPageIndex(place[0] as Parameters<PDFDocumentProxy["getPageIndex"]>[0]) + 1;
      const { x, y } = destinationPoint(place);
      if (y === null) { this.stage.goToPage(number); return; }
      const viewport = (await document.getPage(number)).getViewport({ scale: 1 });
      const [left, top] = viewport.convertToViewportPoint(x ?? 0, y);
      this.reveal(number, left, top, Math.max(LINK_LINE, viewport.width - 2 * left), LINK_LINE);
    } catch { /* A destination the PDF lacks, or a PDF closed meanwhile, leads nowhere. */ }
  }

  private updateControls(): void {
    const count = this.stage.pageCount, page = this.stage.page();
    this.readout.textContent = count ? `${page} / ${count}  ${this.stage.percent}%` : "";
    this.previous.disabled = !count || page <= 1;
    this.next.disabled = !count || page >= count;
    this.fit.disabled = !count;
    this.fit.setAttribute("aria-pressed", String(!!count && this.stage.view.fitting));
    this.onPlaces?.();
  }
}
