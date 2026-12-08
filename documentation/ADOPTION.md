# LabForge adoption of forge-shell

Pinned shell: 2.7.26. Every LabForge module or app-drawn block, and the shell part that covers it. A
**covered** line is moved to the shell in OPEN-095 and its app code is deleted; **domain** is LabForge's own; a
**missing** line waits on the shell OPEN card named.

Status: `adopted` (done), `to move` (covered, not yet moved), `domain`, `missing`.

## Frame and wiring

| LabForge | Shell part | Status |
| --- | --- | --- |
| main.ts createApp: menus, keys, tabs, welcome, panels, Terminal, Messages, status bar, Settings, Help, About | `forge-shell/app/create-app` createApp | adopted |
| app-menus.ts | `forge-shell/app/menu-bar` defineMenuBar | adopted |
| app-settings.ts, editor-settings.ts, file-settings.ts | `forge-shell/app/settings-block` defineSettings, `forge-shell/app/editor-preferences` editorPages | adopted |
| commands.ts, profile.ts | `forge-shell/app/command-definition`, `shared-commands`, `workspace-commands`, `item-command`, `blocks`, `profile` | adopted |
| about.ts | `forge-shell/app/about` showHelp (createApp about hook) | adopted |
| main.ts autosave, draft recovery, the window close prompt, edited mark and title | createApp documents hooks `hasWork`, `draft`, `restore` and `app.edited` (forge-shell 2.7.19); `forge-shell/app/dialogs` askToSave, askToApply for closing a tab | adopted |
| main.ts external change | `forge-shell/app/external-change` askExternalChange | adopted |
| main.ts export | `forge-shell/app/export-files` exportFiles | adopted |
| main.ts file drop on the window | createApp opens dropped `.lfg` reports through `documents.open(path)` (forge-shell 2.7.19) | adopted |
| main.ts health | `forge-shell/app/health` createHealthTracker | adopted |
| main.ts toolbar insert families, command search | createApp toolbar, `forge-shell/app/tool-flyout`, `tool-icons` | adopted |
| main.ts context menus, field popover | `forge-shell/app/context-menu` showContextMenu, showFieldPopover; `forge-shell/app/properties` workspaceMenu | adopted |
| main.ts tips | `forge-shell/app/tips` setTip | adopted |
| main.ts welcome backdrop (welcomeSketch, trackWelcomeBox) | domain: the LaTeX of assets/welcome.tex drawn behind the shell's welcome screen | domain |

## Inspector

| LabForge | Shell part | Status |
| --- | --- | --- |
| Inspector: Build, Document, Files, Outline sections (inspector-parts.ts inspectorParts; the drawing with InspectorSections and InspectorLayout is deleted) | `forge-shell/app/parts` createApp `inspector: { parts() }`, `app.redrawInspector()`; tests/app/inspector-parts.test.ts asserts partsProblems is [] | adopted |
| Build section: Builder; Preview PDF | parts `dropdown`, `check` | adopted |
| Build section: Build PDF or Cancel, Open PDF, with why a disabled button is off | parts `buttons` with a `tip` on each button (OPEN-096) | adopted |
| Document section: Name | parts `value` | adopted |
| Document section: Preset, Language, Font size, Plot colours, Bibliography, each with the main.tex key it sets as its tip; the rows follow the class line by drawing again when it changes (main.ts syncClassControls) | parts `dropdown`, `check` with `tip` (OPEN-096) | adopted |
| Files section: New file, New folder, Add files…; Show hidden files | parts `buttons`, `check` with `tip` (OPEN-096) | adopted |
| Files section: the tree (file-browser.ts fileTreeSpec: the `FileTreeSpec` with LabForge's rules) | part `tree` (OPEN-098) | adopted |
| file-browser.ts move, rename and keep rules | domain: which report paths are locked or stay in their folder, on `forge-shell/app/file-tree` | domain |
| Outline section (outline.ts headings) | part `outline`; the editor takes `app.inspectorPart("outline").extension` through latex-editor.ts `setOutline` (a compartment) after each draw (OPEN-098); outline.ts headings: domain | adopted |
| Project properties… reveals the Document section (key `project`) | `app.revealInspector("project")`; folds are the shell's `inspectorFolds` (OPEN-097) | adopted |
| block-form.ts (Block section, switched off) | deleted while off; parts `dropdown`, `text` when switched on | adopted |

## Stage

| LabForge | Shell part | Status |
| --- | --- | --- |
| latex-editor.ts LaTeX language, completion sources, lint, hover, summaries, spelling ranges | domain: LaTeX | domain |
| latex-editor.ts base setup (history, keymap, line numbers, bracket matching, highlight) | `forge-shell/app/code-editor` codeEditorSetup (reservedKeys, activeLine "no-selection", tab "spaces") | adopted |
| latex-editor.ts find, completion UI, problems, spelling, context menu, selection | `forge-shell/app/find-bar`, `editor-completion`, `editor-problems`, `editor-spelling`, `context-menu`, `code-editor` roundedSelection | adopted |
| editor-commands.ts Tab over lines | `forge-shell/app/code-editor` tabSpaces, through codeEditorSetup tab "spaces" | adopted |
| editor-commands.ts Join lines, Sort lines, Trim trailing whitespace | `forge-shell/app/code-editor` joinLines, sortLines, trimTrailingWhitespace | adopted |
| editor-commands.ts matching \begin and \end | domain: LaTeX | domain |
| line-flash.ts | `forge-shell/app/editor-target` flashLine (with goTo for the caret) | adopted |
| supporting-views.ts each view's EditorView setup | `forge-shell/app/code-editor` createCodeEditor | adopted |
| supporting-views.ts headers, find bar | `forge-shell/app/view-header`, `find-bar` | adopted |
| supporting-views.ts, supporting-view-order.ts dragging views in the side stack | `forge-shell/app/reorder` attachReorder with the header as handle; supporting-view-order.ts only maps the move onto the order | adopted |
| main.ts setupPdfSplitter | `forge-shell/app/splitter` createSplitter (minShare, maxShare, label, onInput) | adopted |
| pdf-stage.ts page layout, pixel budget, pages near the view, pan and zoom, text layer, source click, saved view | `forge-shell/app/preview-stage` PreviewStage with a PdfPreview (drawText, onPointClick, onViewChange, reveal, setPdfView); pdf-stage.ts deleted | adopted |
| pdf-viewer.ts pdf.js rendering of the report (PdfPreview draw, drawText) | domain: preview rendering of the document itself | domain |
| pdf-viewer.ts bar buttons, header | `forge-shell/app/controls` createBarButton, `view-header` | adopted |

## Console

| LabForge | Shell part | Status |
| --- | --- | --- |
| Plots and Tables panes (main.ts consolePanes) | `forge-shell/app/generator-pane` GeneratorPane, kind `menu` | adopted |
| generator-host.ts options, code, patch, read, preview build | `forge-shell/app/generator-fields` field specs; the writing and reading of pgfplots and tables: domain | adopted (data and callbacks only) |
| generator-form.ts, generator-read.ts, generator-patch.ts, generator-commands.ts | domain: pgfplots and table code | domain |
| generator-pdf.ts | domain: pdf.js pages for the shell's preview | domain |
| Terminal commands (framework-commands.ts, tex-commands.ts) | `forge-shell/app/terminal` rows; the LaTeX catalogue: domain | domain |

## Engine and LaTeX reading

source-index.ts, source-reader.ts, spell-check.ts, tex-lint.ts, tex-names.ts, references.ts, report-packages.ts,
document-class.ts, settings-reference.ts, math-preview.ts, code-summaries.ts, command-language.ts,
supporting-file-rules.ts and source/engine: domain (LaTeX, the report class, builds).
