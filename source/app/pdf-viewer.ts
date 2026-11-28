// Licensed under the GNU General Public License v2 or later. See LICENSE.
import { createBarButton } from "forge-shell/app/controls";
import { setTip } from "forge-shell/app/tips";
import { UI_ICONS } from "forge-shell/app/tool-icons";
import { createViewHeader } from "forge-shell/app/view-header";
import { PdfStage, type PdfView } from "./pdf-stage";

/** The report's PDF in the right tile, navigated like the shell's previews; the view is kept per report by the caller. */
export class PdfViewer {
  private onChange: ((view: PdfView) => void) | null = null;
  /** ⌘-click on the PDF: find the source of that spot. */
  onSource: ((page: number, x: number, y: number) => void) | null = null;
  private readonly stage: PdfStage;
  private readonly element: HTMLElement;
  private readonly empty: HTMLElement;
  private readonly readout: HTMLElement;
  private readonly previous: HTMLButtonElement;
  private readonly next: HTMLButtonElement;
  private readonly fit: HTMLButtonElement;

  constructor(onClose: () => void) {
    // The shell's view header, as on the files beside main.tex; it is also the handle that drags the view.
    const head = createViewHeader({ title: "PDF", closeLabel: "Close PDF preview", onClose, actions: [
      { icon: UI_ICONS.chevronLeft, label: "Previous PDF page", run: () => this.stage.goToPage(this.stage.currentPage - 1) },
      { icon: UI_ICONS.chevronRight, label: "Next PDF page", run: () => this.stage.goToPage(this.stage.currentPage + 1) },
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
    this.stage = new PdfStage(this.element, {
      selectable: true,
      sourceClick: (page, x, y) => this.onSource?.(page, x, y),
      changed: () => this.updateControls(),
      viewChanged: view => this.onChange?.(view),
      failed: error => { this.empty.textContent = `Could not display PDF: ${String(error)}`; this.empty.hidden = false; },
    });
  }

  /** Scroll to a box of a page, in points, and outline it for a moment. */
  reveal(page: number, left: number, top: number, width: number, height: number): void { this.stage.reveal(page, left, top, width, height); }
  /** Keep a box in view, moving only when it is out of sight. */
  follow(page: number, left: number, top: number, width: number, height: number): void { this.stage.reveal(page, left, top, width, height, true); }

  close(): void {
    this.onChange = null;
    this.stage.clear();
    this.element.hidden = true;
    this.empty.textContent = "No PDF in this report yet. Build to preview it.";
    this.empty.hidden = false;
    this.updateControls();
  }

  async open(data: Uint8Array, view: PdfView | null, onChange: (view: PdfView) => void): Promise<void> {
    this.close();
    if (view) this.stage.restore(view);
    this.element.hidden = false;
    this.empty.hidden = true;
    try {
      await this.stage.load(data);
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

  private updateControls(): void {
    const count = this.stage.pageCount, page = this.stage.currentPage;
    this.readout.textContent = count ? `${page} / ${count}  ${this.stage.percent}%` : "";
    this.previous.disabled = !count || page <= 1;
    this.next.disabled = !count || page >= count;
    this.fit.disabled = !count;
    this.fit.setAttribute("aria-pressed", String(!!count && this.stage.view.fitting));
  }
}
