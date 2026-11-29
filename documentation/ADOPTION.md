# LabForge adoption of forge-shell

Pinned shell: 2.7.12 (OPEN-095). Every LabForge module or app-drawn block, and the shell part that covers it. A
**covered** line is moved to the shell in OPEN-095 and its app code is deleted; **domain** is LabForge's own; a
**missing** line waits on the shell OPEN card named.

Status: `adopted` (done), `to move` (covered, not yet moved), `domain`, `missing`.

## Frame and wiring

| LabForge | Shell part | Status |
| --- | --- | --- |
| main.ts createApp: menus, keys, tabs, welcome, panels, Terminal, Messages, status bar, Settings, Help, About | `forge-shell/app/create-app` createApp | adopted |
| app-menus.ts | `forge-shell/app/menu-bar` defineMenuBar | adopted |
| app-settings.ts, editor-settings.ts, file-settings.ts | `forge-shell/app/settings-block` defineSettings, `forge-shell/app/editor-preferences` editorPage | adopted |
| commands.ts, profile.ts | `forge-shell/app/command-definition`, `shared-commands`, `workspace-commands`, `item-command`, `blocks`, `profile` | adopted |
| about.ts | `forge-shell/app/about` showHelp (createApp about hook) | adopted |
| main.ts autosave, recovery, unsaved prompts | `forge-shell/app/saving`, `forge-shell/app/dialogs` askToSave, askToApply | adopted |
| main.ts external change | `forge-shell/app/external-change` askExternalChange | adopted |
| main.ts export | `forge-shell/app/export-files` exportFiles | adopted |
| main.ts file drop on the Stage | `forge-shell/app/file-drop` attachFileDrop | adopted |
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
| Build section: Build PDF or Cancel, Open PDF, with why a disabled button is off | missing: OPEN-096 (no tip on buttons parts); stand-in own row | missing |
| Document section: Name | parts `value` | adopted |
| Document section: Preset, Language, Font size, Plot colours, Bibliography, each with the main.tex key it sets as its tip | missing: OPEN-096 (no tip on dropdown and check parts); stand-in own rows | missing |
| Files section: New file, New folder, Add files…; Show hidden files | missing: OPEN-096 (button and check tips); stand-in own rows | missing |
| Files section: the tree (file-browser.ts renderFileArea on `drawFileTree`) | missing: OPEN-098 (no file tree row); stand-in own row | missing |
| file-browser.ts move, rename and keep rules | domain: which report paths are locked or stay in their folder, on `forge-shell/app/file-tree` | domain |
| Outline section (outline.ts headings for `editorOutline`) | missing: OPEN-098 (no outline row); stand-in own row; outline.ts headings: domain | missing |
| Project properties… reveals the Document section (main.ts inspectorReveal) | missing: OPEN-097 (no reveal with parts); stand-in opens the shell's drawn section by its toggle | missing |
| block-form.ts (Block section, switched off) | deleted while off; parts `dropdown`, `text` when switched on | adopted |

## Stage

| LabForge | Shell part | Status |
| --- | --- | --- |
| latex-editor.ts LaTeX language, completion sources, lint, hover, summaries, spelling ranges | domain: LaTeX | domain |
| latex-editor.ts base setup (history, keymap, line numbers, bracket matching, highlight) | missing: OPEN-107 (codeEditorSetup options: reserved keys, active line only without a selection); own base setup kept | missing |
| latex-editor.ts find, completion UI, problems, spelling, context menu, selection | `forge-shell/app/find-bar`, `editor-completion`, `editor-problems`, `editor-spelling`, `context-menu`, `code-editor` roundedSelection | adopted |
| editor-commands.ts Tab over lines | missing: OPEN-107 (Tab to the next tab stop, indent a multi-line selection); tabIndent kept | missing |
| editor-commands.ts Join lines, Sort lines, Trim trailing whitespace | missing: OPEN-102 | missing |
| editor-commands.ts matching \begin and \end | domain: LaTeX | domain |
| line-flash.ts | missing: OPEN-102 | missing |
| supporting-views.ts each view's EditorView setup | `forge-shell/app/code-editor` createCodeEditor | adopted |
| supporting-views.ts headers, find bar | `forge-shell/app/view-header`, `find-bar` | adopted |
| supporting-views.ts, supporting-view-order.ts dragging views in the side stack | missing: OPEN-106 (no drag handle); own header drag kept | missing |
| main.ts setupPdfSplitter | missing: OPEN-105 (a share range, live resize, divider label); own splitter kept | missing |
| pdf-stage.ts page layout, pixel budget, pages near the view, pan and zoom | `forge-shell/app/preview-stage` PreviewStage with PdfPreview (pdfLayout, PdfSheets, pdfPagesNear) | missing: OPEN-103 (text layer, source click, view callback) |
| pdf-stage.ts pdf.js rendering of the report | domain: preview rendering of the document itself | domain |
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
