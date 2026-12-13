// Licensed under the GNU General Public License v2 or later. See LICENSE.
// Report-local text views beside main.tex. The PDF is another movable view in the same stack.
import { type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { syntaxHighlighting } from "@codemirror/language";
import { createCodeEditor } from "forge-shell/app/code-editor";
import { createViewHeader } from "forge-shell/app/view-header";
import { UI_ICONS } from "forge-shell/app/tool-icons";
import { latexHighlight, latexLanguage, latexPreferences } from "./latex-editor";
import { FindController, createFindBar } from "forge-shell/app/find-bar";
import { supportingFileEditable } from "./supporting-file-rules";
import { moveSupportingView } from "./supporting-view-order";
import { attachReorder } from "forge-shell/app/reorder";

export type SupportingView = {
  projectId: string; path: string; root: HTMLElement; head: HTMLElement; view: EditorView;
  diskText: string; dirty: boolean; editable: boolean; asking: boolean; finder: FindController;
};

export class SupportingViews {
  private readonly stack: HTMLElement;
  private readonly column: HTMLElement;
  private readonly pdf: HTMLElement;
  private readonly views = new Map<string, SupportingView[]>();
  private readonly orders = new Map<string, string[]>();
  private projectId: string | null = null;
  private pdfOpen = false;
  private language = "el";

  constructor(
    /** The shell splitter's divider between main.tex and this column. */
    private readonly divider: HTMLElement,
    /** The column was shown or hidden. */
    private readonly columnChanged: () => void,
    private readonly changed: (file: SupportingView) => void,
    private readonly closeRequested: (file: SupportingView) => void,
    private readonly revealRequested: (file: SupportingView) => void = () => {},
    /** The caret or selection of a view moved. */
    private readonly caretMoved: () => void = () => {}) {
    this.stack = document.getElementById("side-stack")!;
    this.column = document.getElementById("pdf-side")!;
    this.pdf = document.getElementById("pdf-tile")!;
    this.pdf.dataset.sideView = "pdf";
    // The shell's drag to rearrange: the view headers are the handles, and a line shows where a view will land.
    attachReorder(this.stack, { axis: "y", handle: ".side-view-head", items: () => this.visibleTiles(), onMove: (from, to) => this.move(from, to) });
  }

  files(projectId: string): SupportingView[] { return this.views.get(projectId) ?? []; }
  hasDirty(projectId: string): boolean { return this.files(projectId).some(file => file.dirty); }
  find(projectId: string, path: string): SupportingView | undefined { return this.files(projectId).find(file => file.path === path); }
  focused(): SupportingView | undefined { return this.projectId ? this.files(this.projectId).find(file => file.view.hasFocus) : undefined; }

  showProject(projectId: string | null, pdfOpen: boolean, language: string): void {
    this.projectId = projectId; this.pdfOpen = pdfOpen; this.language = language;
    for (const group of this.views.values()) for (const file of group) file.root.hidden = file.projectId !== projectId;
    this.render();
    this.setLanguage(language);
  }
  /** Whether the file has unsaved text, with the unsaved dot of its header. */
  setDirty(file: SupportingView, dirty: boolean): void {
    file.dirty = dirty;
    file.head.querySelector(".view-dirty")!.classList.toggle("on", dirty);
  }
  setPdfOpen(open: boolean): void { this.pdfOpen = open; this.render(); }
  setLanguage(language: string): void {
    this.language = language;
    for (const file of this.projectId ? this.files(this.projectId) : []) file.view.contentDOM.lang = language;
  }

  open(projectId: string, path: string, text: string): SupportingView {
    const existing = this.find(projectId, path);
    if (existing) { existing.view.focus(); return existing; }
    const editable = supportingFileEditable(path);
    const root = document.createElement("section"); root.className = "side-view supporting-view";
    // The shell's view header; its unsaved dot follows the file below. The header is also the handle that drags the view.
    let file: SupportingView | null = null;
    const manager = navigator.platform.includes("Mac") ? "Finder" : "File Explorer";
    const head = createViewHeader({ title: path, closeLabel: `Close ${path}`,
      actions: [{ icon: UI_ICONS.reveal, label: `Show in ${manager}`, run: () => { if (file) this.revealRequested(file); } }],
      onClose: () => { if (file) this.closeRequested(file); } });
    head.classList.add("side-view-head");
    const surface = document.createElement("div"); surface.className = "supporting-editor-surface"; root.append(head, surface);
    const finder = new FindController(() => view, createFindBar(path));
    // The shell's editor (line numbers, history, brackets, keymaps, syntax colours); LabForge adds its LaTeX language, find and preferences.
    const extensions: Extension[] = [...finder.extensions(),
      // The shell's editor preferences, redrawn as they change, as in the LaTeX editor.
      latexPreferences(),
      EditorView.editable.of(editable),
      EditorView.updateListener.of(update => { if (update.selectionSet) this.caretMoved(); }),
      EditorView.contentAttributes.of({ "aria-label": `${path} editor`, autocapitalize: "off", autocorrect: "off" }),
    ];
    const latex = path.endsWith(".tex") || path.endsWith(".cls") || path.endsWith(".sty");
    const view = createCodeEditor({ parent: surface, doc: text, readOnly: !editable,
      language: latex ? [latexLanguage, syntaxHighlighting(latexHighlight)] : undefined, extensions,
      onChange: current => {
        if (!file) return;
        // A file written with CRLF is the same text with LF in the editor.
        this.setDirty(file, current !== file.diskText.replace(/\r\n/g, "\n"));
        this.changed(file);
      } });
    view.contentDOM.lang = this.language;
    file = { projectId, path, root, head, view, diskText: text, dirty: false, editable, asking: false, finder };
    root.dataset.sideView = path;
    const group = this.files(projectId);
    if (!this.views.has(projectId)) this.views.set(projectId, group);
    group.push(file);
    const order = this.orders.get(projectId) ?? ["pdf"];
    if (!this.orders.has(projectId)) this.orders.set(projectId, order);
    order.push(path);
    this.render();
    view.focus();
    return file;
  }

  remove(file: SupportingView): void {
    const group = this.files(file.projectId);
    this.views.set(file.projectId, group.filter(item => item !== file));
    this.orders.set(file.projectId, (this.orders.get(file.projectId) ?? []).filter(path => path !== file.path));
    file.view.destroy(); file.root.remove(); this.render();
  }
  forget(projectId: string): void { for (const file of [...this.files(projectId)]) this.remove(file); this.views.delete(projectId); this.orders.delete(projectId); }

  private visibleTiles(): HTMLElement[] { return [...this.stack.querySelectorAll<HTMLElement>(":scope > .side-view")].filter(tile => !tile.hidden); }
  /** The view at `from` among the visible ones goes before the one at `to` (`to` is the count: after the last). */
  private move(from: number, to: number): void {
    const projectId = this.projectId, ids = this.visibleTiles().map(tile => tile.dataset.sideView!);
    if (!projectId || !ids[from]) return;
    const next = to < ids.length ? moveSupportingView(this.orders.get(projectId) ?? ["pdf"], ids[from], ids[to], "above") : moveSupportingView(this.orders.get(projectId) ?? ["pdf"], ids[from], ids[ids.length - 1], "below");
    if (!next) return;
    this.orders.set(projectId, next);
    this.render();
  }

  private render(): void {
    if (!this.projectId) { this.column.hidden = this.divider.hidden = true; this.columnChanged(); return; }
    const order = this.orders.get(this.projectId) ?? ["pdf"];
    const tiles = order.map(path => path === "pdf" ? this.pdf : this.find(this.projectId!, path)?.root).filter((tile): tile is HTMLElement => !!tile);
    this.stack.replaceChildren(...tiles);
    this.pdf.hidden = !this.pdfOpen;
    for (const file of this.files(this.projectId)) file.root.hidden = false;
    const visible = tiles.filter(tile => !tile.hidden);
    this.column.hidden = this.divider.hidden = !visible.length;
    this.columnChanged();
    this.stack.querySelectorAll(".side-view-divider").forEach(node => node.remove());
    for (let i = 1; i < visible.length; i++) {
      const split = document.createElement("div"); split.className = "side-view-divider"; split.setAttribute("role", "separator"); split.setAttribute("aria-label", "Resize adjacent views"); split.tabIndex = 0;
      visible[i].before(split);
      split.addEventListener("pointerdown", event => {
        const upper = visible[i - 1], lower = visible[i];
        const startY = event.clientY, startUpper = upper.getBoundingClientRect().height, startLower = lower.getBoundingClientRect().height;
        split.setPointerCapture(event.pointerId);
        const move = (next: PointerEvent) => { const upperHeight = Math.max(120, Math.min(startUpper + startLower - 120, startUpper + next.clientY - startY)); upper.style.flex = `0 0 ${upperHeight}px`; lower.style.flex = `0 0 ${startUpper + startLower - upperHeight}px`; };
        const stop = () => { split.removeEventListener("pointermove", move); split.removeEventListener("pointerup", stop); };
        split.addEventListener("pointermove", move); split.addEventListener("pointerup", stop);
      });
    }
    for (const file of this.files(this.projectId)) file.view.requestMeasure();
  }
}
