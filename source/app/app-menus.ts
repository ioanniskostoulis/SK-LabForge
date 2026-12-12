// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The menus of LabForge, apart from the page, so tests/app/conformance.ts checks them against the shell's blocks. The
// shell brings every standard menu and item (File, Edit, View, Help) for the editor environment and the declared
// blocks; LabForge adds its own items and the Document menu by definition only (forge-shell/app/menu-bar).
import config from "../../forge.config.json";
import { defineMenuBar } from "forge-shell/app/menu-bar";
import { APP_COMMANDS, BLOCKS, ENVIRONMENT } from "./commands";

/** What LabForge's own toggles show; main.ts keeps it current and the menus read it each time they are built. */
export const menuState = { wrap: false, showHidden: false, pdfFollow: false, buildOnSave: false, pdfOpen: false };

const mac = typeof navigator !== "undefined" && /Mac/.test(navigator.platform);

export const MENU_BAR = defineMenuBar({
  environment: ENVIRONMENT, blocks: BLOCKS, product: config.identity.name, noun: config.document.noun,
  items: {
    file: [
      { type: "action", id: "file.new-plain", name: "New plain LaTeX file", command: null, shortcut: null, requires: "none" },
      { type: "action", id: "file.show-contents", name: "Show project contents", command: null, shortcut: null, requires: "document" },
      { type: "action", id: "file.show-in-finder", name: mac ? "Show file in Finder" : "Show file in File Explorer", command: null, shortcut: null, requires: "document" },
    ],
    edit: [
      { type: "action", id: "edit.rename-label", name: "Rename label…", command: null, shortcut: null, requires: "document" },
    ],
    view: [
      // The key shows the preview, and hides it again while it is shown.
      { type: "toggle", id: "view.pdf", name: "PDF preview", command: null, shortcut: "CmdOrCtrl+Alt+P", requires: "document", checked: () => menuState.pdfOpen },
      { type: "toggle", id: "view.pdf-follow", name: "PDF follows cursor", command: null, shortcut: null, requires: "none", checked: () => menuState.pdfFollow },
      { type: "separator" },
      { type: "toggle", id: "view.wrap", name: "Wrap text", command: null, shortcut: "CmdOrCtrl+Shift+W", requires: "none", checked: () => menuState.wrap },
      { type: "toggle", id: "view.hidden-files", name: "Show hidden files", command: null, shortcut: null, requires: "none", checked: () => menuState.showHidden },
      { type: "separator" },
      { type: "action", id: "view.fold-all", name: "Fold all", command: null, shortcut: null, requires: "document" },
      { type: "action", id: "view.unfold-all", name: "Unfold all", command: null, shortcut: null, requires: "document" },
    ],
    help: [{ type: "action", id: "writing.helper", name: "Writing helper…", command: "helper", shortcut: null, requires: "none" }],
  },
  menus: [{
    id: "document", name: "Document", items: [
      // The key that builds also cancels a running build (main.ts run()).
      { type: "action", id: "document.build", name: "Build PDF", command: null, shortcut: "CmdOrCtrl+Shift+B", requires: "document" },
      { type: "action", id: "document.cancel-build", name: "Cancel build", command: "cancel", shortcut: null, requires: "document" },
      { type: "separator" },
      { type: "action", id: "document.show-in-pdf", name: "Show in PDF", command: null, shortcut: null, requires: "document" },
      { type: "action", id: "document.reveal-pdf", name: mac ? "Show PDF in Finder" : "Show PDF in File Explorer", command: null, shortcut: "CmdOrCtrl+Alt+R", requires: "document" },
      { type: "toggle", id: "document.build-on-save", name: "Build on save", command: null, shortcut: null, requires: "none", checked: () => menuState.buildOnSave },
      { type: "separator" },
      { type: "action", id: "document.insights", name: "Insights…", command: null, shortcut: null, requires: "document" },
    ],
  }],
  // The zooms set the editor's text size; text has nothing to fit, so LabForge has no Fit.
  hide: ["view.fit"],
  commands: APP_COMMANDS,
});
