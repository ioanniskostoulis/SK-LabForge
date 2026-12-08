// Licensed under the GNU General Public License v2 or later. See LICENSE.
import { createBarButton } from "forge-shell/app/controls";
import { setTip } from "forge-shell/app/tips";
import { UI_ICONS } from "forge-shell/app/tool-icons";
import { createViewHeader } from "forge-shell/app/view-header";
import { GlobalWorkerOptions, TextLayer, getDocument } from "pdfjs-dist";
import { PreviewStage, type PdfPreview, type PdfViewState } from "forge-shell/app/preview-stage";

GlobalWorkerOptions.workerSrc = new URL("./pdf.worker.min.mjs", import.meta.url).href;
/** CSS px to a PDF point. */
const point = 96 / 72;

/** The report's PDF in the right tile, on the shell's PreviewStage; the view is kept per report by the caller. */
export class PdfViewer {
  private onChange: ((view: PdfViewState) => void) | null = null;
  /** ⌘-click on the PDF: find the source of that spot. */
  onSource: ((page: number, x: number, y: number) => void) | null = null;
  private readonly stage: PreviewStage;
  private readonly element: HTMLElement;
  private readonly empty: HTMLElement;
  private readonly readout: HTMLElement;
  private readonly previous: HTMLButtonElement;
  private readonly next: HTMLButtonElement;
  private readonly fit: HTMLButtonElement;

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
  }

  /** Scroll to a box of a page, in points, and outline it for a moment. */
  reveal(page: number, left: number, top: number, width: number, height: number): void { this.stage.reveal(page, { x: left, y: top, w: width, h: height }, { mode: "always" }); }
  /** Keep a box in view, moving only when it is out of sight. */
  follow(page: number, left: number, top: number, width: number, height: number): void { this.stage.reveal(page, { x: left, y: top, w: width, h: height }, { mode: "if-hidden" }); }

  close(): void {
    this.onChange = null;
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
        },
        onPointClick: at => this.onSource?.(at.page, at.x, at.y),
        onPageChange: () => this.updateControls(),
        onViewChange: () => { this.updateControls(); const view = this.stage.pdfView(); if (view) this.onChange?.(view); },
        close: () => { void task.destroy(); } };
    } catch (error) { void task.destroy(); throw error; }
  }

  private updateControls(): void {
    const count = this.stage.pageCount, page = this.stage.page();
    this.readout.textContent = count ? `${page} / ${count}  ${this.stage.percent}%` : "";
    this.previous.disabled = !count || page <= 1;
    this.next.disabled = !count || page >= count;
    this.fit.disabled = !count;
    this.fit.setAttribute("aria-pressed", String(!!count && this.stage.view.fitting));
  }
}
