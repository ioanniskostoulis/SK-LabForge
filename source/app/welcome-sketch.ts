// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The welcome page's backdrop: the LaTeX of assets/welcome.tex drawn as the editor draws it, with line numbers,
// token and bracket colours, at the editor's text size, faded out around the welcome title, buttons and hint.

import type { EditorPreferenceValues } from "forge-shell/app/editor-preferences";
import { bracketDepths, latexRuns } from "./latex-editor";

// =====================================================================================================================
// GIVEN VALUES                                                                             @anchor welcome-sketch.given
// =====================================================================================================================
/** The welcome LaTeX (assets/welcome.tex), put in by the build. */
declare const __LABFORGE_WELCOME__: string;
/** Where the editor preferences are read: the text size, line height and bracket colours. */
type PreferenceSource = { get(): EditorPreferenceValues };

// =====================================================================================================================
// METHOD                                                                                  @anchor welcome-sketch.method
// =====================================================================================================================
/**
 * The welcome page's backdrop: the text of `assets/welcome.tex`, laid out and coloured exactly as the editor draws it (same gutter, text size,
 * bracket colours), so opening a report changes nothing but the fade. Faded out behind the actions.
 */
export function welcomeSketch(preferences: PreferenceSource): HTMLElement {
  const lines = __LABFORGE_WELCOME__.replace(/\r\n/g, "\n").trimEnd().split("\n");
  const whole = lines.join("\n");
  const depths = new Map(bracketDepths(whole, 0, whole.length));
  const backdrop = document.createElement("div");
  backdrop.className = "empty-backdrop"; backdrop.setAttribute("aria-hidden", "true");
  const sketch = document.createElement("div");
  sketch.className = "empty-sketch";
  let offset = 0;
  const brackets = preferences.get();
  lines.forEach((text, index) => {
    const row = document.createElement("div");
    const number = document.createElement("span"); number.className = "empty-sketch-number"; number.textContent = String(index + 1);
    row.append(number);
    // One class list per character (token colour, bracket colour), joined into runs of equal classes.
    const classes: string[] = [];
    for (const run of latexRuns(text)) for (let i = 0; i < run.text.length; i++) classes.push(run.kind ? `syntax-${run.kind}` : "");
    for (let i = 0; i < text.length; i++) {
      const depth = depths.get(offset + i);
      if (depth === undefined) continue;
      classes[i] = [brackets.bracketColours ? `cm-bracket-${depth % 3 + 1}` : "", brackets.dimBrackets ? `cm-bracket-dim-${Math.min(depth, 5) + 1}` : "", classes[i]].filter(Boolean).join(" ");
    }
    for (let i = 0; i < text.length;) {
      let j = i; while (j < text.length && classes[j] === classes[i]) j++;
      if (!classes[i]) row.append(text.slice(i, j));
      else { const span = document.createElement("span"); span.className = classes[i]; span.textContent = text.slice(i, j); row.append(span); }
      i = j;
    }
    offset += text.length + 1;
    sketch.append(row);
  });
  backdrop.append(sketch);
  return backdrop;
}
/** Gives the backdrop the editor's stored text size and line height, as every editor sets them on itself. */
export function sizeWelcome(preferences: PreferenceSource): void {
  const { fontSize, lineHeight } = preferences.get();
  const sketch = document.querySelector<HTMLElement>(".empty-sketch");
  sketch?.style.setProperty("--editor-size", `${fontSize}px`);
  sketch?.style.setProperty("--editor-leading", String(lineHeight));
}
/** Tells the backdrop where the welcome title, buttons and hint are (`--welcome-box-*`, in px from its top left), so its fade is measured from them and not from the page. */
export function trackWelcomeBox(welcome: HTMLElement, backdrop: HTMLElement): void {
  const measure = (): void => {
    const area = backdrop.getBoundingClientRect();
    const boxes = [...welcome.children].filter(child => child !== backdrop).map(child => child.getBoundingClientRect()).filter(box => box.width && box.height);
    if (!area.width || !boxes.length) return;
    const left = Math.min(...boxes.map(box => box.left)), right = Math.max(...boxes.map(box => box.right));
    const top = Math.min(...boxes.map(box => box.top)), bottom = Math.max(...boxes.map(box => box.bottom));
    const set = (name: string, value: number) => backdrop.style.setProperty(name, `${Math.round(value)}px`);
    set("--welcome-box-width", right - left); set("--welcome-box-height", bottom - top);
    set("--welcome-box-x", (left + right) / 2 - area.left); set("--welcome-box-y", (top + bottom) / 2 - area.top);
  };
  const observer = new ResizeObserver(measure);
  observer.observe(backdrop);
  for (const child of welcome.children) if (child !== backdrop) observer.observe(child);
  measure();
}
