# LabForge adoption of forge-shell

Pinned shell: 2.7.41. What the shell provides to LabForge, what stays LabForge's own, and what is not used. Module
names are under `forge-shell/`.

## Desktop process (source/desktop)

| What | Shell part |
| --- | --- |
| Open and save dialogs open in their last folder, after a restart too | `desktop/dialog-folders` rememberFolders, around every `showOpenDialog` and `showSaveDialog` of main.ts, the export's included. Choose a spreadsheet gives the report's folder as an absolute `defaultPath`, which is kept |
| Open recent follows the files | `desktop/recent-files` registerRecentFilesIpc; createApp checks the list. A renamed report, which is a folder, keeps its place under its new name (forge-shell 2.7.39). Open reports are folders the main process keeps: it finds them with the shell's `opened` and `find` (2.7.41) and continues there with relocateProject, so the shell's `approvals` and `moved` hook (2.7.40) are left out |
| Settings window, settings folder, shared settings of all apps | `desktop/settings-window`, `settings-folder`, `shared-settings-file` |
| Window: title bar, full screen, close prompt, menu bar, splash | `desktop/title-bar`, `full-screen`, `window-state`, `native-menu`, `splash` |
| Export (ZIP), updates, spelling, opener of the report folder | `desktop/export-main`, `updater`, `spelling-main`, `package-folder` |
| preload.ts: `window.forge` | `desktop/bridge` createDesktopBridge; `window.labforge` is LabForge's own report calls |
| The shared desktop IPC | `desktop/ipc-main` registerShellMainIpc |

## Frame (source/app)

| What | Shell part |
| --- | --- |
| Menus, keys, tool strip, tabs, welcome, panels, Terminal, Messages, status bar, Settings, Help, About, focus boxes | `app/create-app` createApp |
| Autosave, draft recovery, close prompt, edited mark and title | createApp `documents` hooks; LabForge's `hasWork`, `draft`, `restore` |
| Menus, commands, Settings rows, profile | `app/menu-bar`, `command-definition`, `command-help`, `shared-commands`, `workspace-commands`, `item-command`, `blocks`, `profile`, `settings-block`, `editor-preferences` |
| Status bar right side: position, selection, zoom | `app/status-bar` StatusPlaces, followStatusView over main.tex and the side column; editorPlaces, previewPlaces. The column is one view to the shell, and main.ts keeps which of its tiles was last used, since files open and close |
| Status bar left side: Ready or Building, a passing message | frame-status.ts, LabForge's own words in `StatusBarState` |
| Dialogs, external change, context menus, tips, properties | `app/dialogs`, `external-change`, `context-menu`, `tips`, `properties` |
| Export, health, About | `app/export-files`, `health`, `about` |
| Inspector: Build, Document, Files, Outline | `app/parts`, `inspector-presets`, `controls`, `file-tree`, `editor-outline` |
| Toolbar insert families and command search | createApp toolbar, `app/tool-flyout`, `tool-icons` |
| Numbers and dates written in the chosen format | `app/formats` |

## Stage and Console

| What | Shell part |
| --- | --- |
| LaTeX editor and supporting views: setup, find, completion, problems, spelling, cards | `app/code-editor`, `find-bar`, `editor-completion`, `editor-options`, `editor-problems`, `editor-spelling`, `editor-card`, `editor-target`, `surface` |
| The look of every editor: gutters, lines, caret, selection, matches, brackets, folding | the shell's `.shell-editor` styles. app.css only sizes the editors, and draws what the shell has no part for: Go to line, the minimap that marks problems, the LaTeX token colours |
| Side column: headers, drag to rearrange, splitter against main.tex | `app/view-header`, `reorder`, `splitter` |
| PDF preview: pages, pan and zoom, text layer, saved view | `app/preview-stage` PreviewStage; pdf.js draws the pages |
| Plots and Tables | `app/generator-pane`, `generator-fields`, `generator-layout`, `colour-palettes` |
| Terminal commands | `app/terminal` |

## Build and checks (scripts)

`scripts/build`, `app-identity`, `package-config`, `dmg-background`, `build-installer`, `version-hook`, `web`,
`serve`, `check-app`, `check-release` and `checks`.

## LabForge's own

LaTeX reading and checking (source-index.ts, source-reader.ts, spell-check.ts, tex-lint.ts, tex-names.ts,
references.ts, report-packages.ts, document-class.ts, settings-reference.ts, math-preview.ts, code-summaries.ts,
command-language.ts, supporting-file-rules.ts), the pgfplots and table code (generator-*.ts), the report projects and
builds (source/engine), file-browser.ts's rules for locked and fixed paths, editor-commands.ts's matching `\begin`
and `\end`, the PDF's links, the LaTeX drawn behind the welcome screen, and the table of Insights (the shell has no plain
table for dialogs, so insights-dialog.ts fills one in the classes of its review dialogs).

## Not used

| Shell mechanism | Why |
| --- | --- |
| The export window (`ExportHost.window`) | LabForge exports a ZIP, which has no options or preview |
| Typed prefixes and units (`prefixes`, `units`, `unit`), `mathText`, `readDate` | No LabForge field takes such a number, mathematics or a date |
