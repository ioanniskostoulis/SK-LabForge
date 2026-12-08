// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The editor's options. The shell owns the shared ones (forge-shell/app/editor-preferences: caret, brackets,
// highlight, gutter, view, indentation, saving, spelling), kept in their own store and shown on Settings › Editor and
// Settings › Editing and by the `editor` command; LabForge keeps only its LaTeX options here, in the `editor` app
// preference, and adds them as a section of the Editing page.
import { EDITOR_PREFERENCE_DEFAULTS, EDITOR_TOGGLES, TAB_SIZES, parseEditorPreferences, type EditorPreferenceValues } from "forge-shell/app/editor-preferences";

/** LabForge's own editor options, kept as one app preference object (`editor` in `labforge.settings`). */
export type LatexEditorOptions = {
  mathPreview: boolean;
  commandLanguage: boolean;
  /** Long options and references shown as summaries while the cursor is elsewhere (code-summaries.ts). Switched off for now: not offered as an option, so it stays false. */
  summaries: boolean;
};
/** What an editor is drawn with: the shell's shared preferences and LabForge's own options. */
export type EditorSettings = Readonly<EditorPreferenceValues> & LatexEditorOptions;
export type LatexToggle = keyof LatexEditorOptions;

export const latexEditorDefaults: LatexEditorOptions = { mathPreview: false, commandLanguage: false, summaries: false };
export const editorDefaults: EditorSettings = { ...EDITOR_PREFERENCE_DEFAULTS, ...latexEditorDefaults };

/** LabForge's options offered in View › Editor, Settings › Editing and as Terminal commands of their own (`mathpreview on`). */
export const latexToggles: readonly { key: Exclude<LatexToggle, "summaries">; name: string; label: string; tip: string }[] = [
  { key: "mathPreview", name: "mathpreview", label: "Math preview", tip: "Show the formula under the caret, typeset, while the caret is inside it." },
  { key: "commandLanguage", name: "commandlanguage", label: "English input for LaTeX commands", tip: "Type a command's name with the English keyboard, then return to the keyboard you were using." },
];

/** Overlay stored values on the defaults; a missing or invalid value keeps its default. */
export function restoreEditorSettings(stored: unknown): LatexEditorOptions {
  const source = stored && typeof stored === "object" ? stored as Record<string, unknown> : {};
  const settings = { ...latexEditorDefaults };
  for (const key of Object.keys(latexEditorDefaults) as LatexToggle[]) if (typeof source[key] === "boolean") settings[key] = source[key] as boolean;
  return settings;
}

/** A whole set of options sent between processes (the menu state), with anything invalid replaced by its default. */
export function restoreEditorOptions(stored: unknown): EditorSettings {
  return { ...parseEditorPreferences(stored), ...restoreEditorSettings(stored) };
}

/** The earlier names of the shared options in LabForge's `editor` preference, before the shell owned them. */
const LEGACY_NAMES: Partial<Record<keyof EditorPreferenceValues, string>> = {
  closeBrackets: "autoClose", bracketColours: "bracketColors", dimBrackets: "bracketDimmed", caretMargin: "cursorMargin", trimOnSave: "trimSave",
};

/**
 * The shared options LabForge kept itself before forge-shell 8 (`editor` in `labforge.settings`, and the earlier
 * top-level `editorWrap`), in the shell's names, to move into the shell's store once. Null when none was stored.
 */
export function legacyEditorPreferences(stored: unknown, legacyWrap?: unknown): Partial<EditorPreferenceValues> | null {
  const source = stored && typeof stored === "object" ? stored as Record<string, unknown> : {};
  const moved: Partial<EditorPreferenceValues> = {};
  for (const { key } of EDITOR_TOGGLES) {
    const value = source[LEGACY_NAMES[key] ?? key];
    if (typeof value === "boolean") moved[key] = value;
  }
  if (moved.wrap === undefined && typeof legacyWrap === "boolean") moved.wrap = legacyWrap;
  const tabSize = TAB_SIZES.find(size => size === source.tabSize);
  if (tabSize) moved.tabSize = tabSize;
  // The earlier "Bracket style: grey scale" choice is the dimmed option.
  if (source.bracketStyle === "grey" && moved.dimBrackets === undefined) { moved.dimBrackets = true; moved.bracketColours = false; }
  return Object.keys(moved).length ? moved : null;
}

/** `mathpreview [on|off]` and `commandlanguage [on|off]`. Returns null for invalid arguments. */
export function latexOptionCommand(name: string, args: readonly string[], settings: LatexEditorOptions): { lines: string[]; patch?: Partial<LatexEditorOptions> } | null {
  const toggle = latexToggles.find(item => item.name === name);
  if (!toggle || args.length > 1) return null;
  const value = args[0]?.toLowerCase();
  if (value === undefined) return { lines: [`${toggle.label} is ${settings[toggle.key] ? "on" : "off"}.`] };
  if (value !== "on" && value !== "off") return null;
  const on = value === "on";
  if (settings[toggle.key] === on) return { lines: [`${toggle.label} is already ${value}.`] };
  return { lines: [`${toggle.label} ${on ? "enabled" : "disabled"}.`], patch: { [toggle.key]: on } };
}
