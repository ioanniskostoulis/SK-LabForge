# LabForge interface profile

The profile contains the values specific to LabForge (SK LabForge). The shared shell, tokens, geometry, motion, menu, Terminal, Help and message rules of the `GUIDELINES.md` of the pinned `forge-shell` apply unchanged and are not repeated. A value that is not decided is marked `to decide`, and a feature that LabForge does not have is marked `none`. The class and its commands are described in [the report class reference](user/FRAMEWORK.md).

## 1. Identity

| Field | Value |
|---|---|
| Product name and capitalisation | `LabForge` |
| Legal name | `SK LabForge`: what the operating system shows, the installer, the release files and the repository (`identity.productName`) |
| Summary | a desktop workspace for writing LaTeX reports and producing their PDF, plots and tables (`identity.summary`) |
| Family | SK Forge |
| Lowercase id | `labforge` |
| Purpose | LaTeX report workspace |
| Version source | `VERSION` |
| Author and credits | Ioannis Kostoulis (`identity.author`); credits and third-party work in `NOTICE.md` |
| Licence | GPL-2.0-or-later; the LabForge and SK LabForge names, logo and icon are not licensed by it |
| App icon source and packaging paths | Drawn by forge-shell from `forge.config.json` into `build/identity` (`icon.png`, `app.icns`, `app.ico`); packaged by `forge-shell package-config` |
| Application icon capital and colour | `L`; `#d6492e` (`desktop.iconColour`) |
| ASCII wordmark path | `build/identity/logo.txt`, drawn by forge-shell |
| Wordmark source | `renderWordmark("LabForge")` of forge-shell, generated on every build |
| Artwork provenance | The capital L of GFS Artemisia Bold, placed by forge-shell's identity rule |
| Browser preview port | `4185`, overridden by `PORT` |

## 2. Documents

| Field | Value |
|---|---|
| Primary noun | Report project, shortened to report |
| Extension and MIME type | `.lfg`; `application/vnd.labforge.project` (type identifier `com.labforge.project`, conforming to `com.apple.package`) |
| Document icon files | `build/identity/lfg.png`, `lfg.icns`, `lfg.ico`, drawn by forge-shell |
| Document icon ink colour | `#d93b3b`; label `LFG` |
| File association | `LabForge Project`, role editor |
| New | `Untitled n` tab holding the template `main.tex`, the class, `.latexmkrc` and the folders; no file is written |
| Open | Native dialog; opens `.lfg` archives; a folder or an earlier opener file can be imported or upgraded |
| Save and Save as | The first Save chooses a `.lfg` location; later saves rewrite the archive |
| Import | Files added through Add files… or dropped on a folder or the list go to that folder of the project |
| Export formats | The PDF built by the Builder, opened with the operating-system PDF application |
| Document tabs | Yes; each tab is a whole report project. Dragging a tab rearranges the open reports for this window (the shell's `onReorder`) |
| Supporting views | Text files open in a right-hand stack beside `main.tex`; the PDF preview uses that stack too. Drag a view head to reorder it; an accent line shows the drop edge. Drag a divider to resize adjacent views. No supporting file creates a report tab. The PDF header shows build and freshness text, and its close button turns preview off |
| Dirty-state rule | A dot after an unsaved edit of any file or setting of the archive |
| Close prompt | Save, Discard, Cancel |
| Project holds several files | Yes: `main.tex` (required, edited in the centre view), `graphics/`, `plots/`, `tables/` and dotted support files `.settings.tex` and `.labforge.cls` |
| New view content | `assets/templates/report/main.tex` of 17 lines, with the class line and an empty body |
| Welcome button labels | `New report`, `Open…` |

## 3. Theme

| Token | Dark | Light |
|---|---|---|
| `--accent` | `#e84c4c` | `#b92d30` |
| `--accent-light` | `#e84c4c` | `#b92d30` |
| `--accent-about` | `#e84c4c` | `#b92d30` |
| `--accent-fill` | `#a82a2d` | `#a82a2d` |
| `--accent-hover` | `#8e2225` | `#8e2225` |

`--accent-foreground` remains `#ffffff`. The shell rejects an accent below a contrast ratio of 4.5:1 when the application builds.

| Item | Value |
|---|---|
| Contrast of `--accent-fill` with white | Checked by `brandCss` at every build; the value is not recorded here |
| Syntax colours | The shell's `--syntax-*` tokens: commands `--syntax-name`; preamble commands, `\\`, `&` and mathematics `--syntax-keyword`; comments and folded ranges `--syntax-comment`; environment names `--text` |
| Bracket pair colours | The shell's `--syntax-bracket-1` to `3`, and `--syntax-bracket-dim` for dimmed brackets |
| Colours derived from tokens | Text `--text`, line numbers `--text3`, caret `--accent-light`, selection `--accent` at 30% (45% in the PDF text layer) |
| Plots and Tables panes | No data colours; the previews are PDFs drawn by the class, and the chrome uses `--well`, `--hairline`, `--text`, `--text2`, `--text3` and `--accent` |

LabForge has no colours of its own beyond the accents; `dataColors` in `forge.config.json` is empty.

## 4. Workspace

| Field | Value |
|---|---|
| Centre views | The LaTeX editor (CodeMirror 6) with an optional PDF preview tile, closed when a report opens |
| Inspector sections | Build, Document, Files and Outline, laid out with the shell's `InspectorLayout` presets (workspace, document, two Trees), all expanded |
| Build section | The action row Build PDF (primary, Cancel while a build runs), Open PDF and Show in Finder (File Explorer on Windows), then Builder and Preview PDF |
| Folds that persist | None; both sections expand at every launch |
| Bottom tabs | Terminal, Plots, Tables, Messages |
| Default panel sizes | Inspector 246 px on the right; bottom panel 246 px; no override |

Build holds Build PDF, Open PDF and Show in Finder, the builder (XeLaTeX or LuaLaTeX) and Preview PDF. Document holds the Name row, Preset, Language, Font size, Paper size (Custom adds Paper width and Paper height, in mm), Plot colours, Bibliography and Reference style (`bib-style`, off until Bibliography is on; a style typed by hand is listed by its name); every row is a shell control (`forge-shell/app/controls`). Outline lists the headings of `main.tex` with the shell's `editorOutline`, marks the one the caret is under and moves the caret to a heading on a click. A starred heading has no number, an appendix and its subsections have the number the PDF prints (A, A.I with the LabForge class, A.1 in plain LaTeX), and the shell counts the rest by level. Files has New file, New folder and Add files…, then Show hidden files, then the tree; Outline follows Files. The browser preview prints the layout's problems (`InspectorLayout.problems()`) to the console. Plot colours shows Black and the shared set palettes with their swatches and writes `plot-colors` into the preamble of `main.tex`; Settings › General › Plots › Plot colours chooses the one a new report starts with (Black unless changed), drawn as the shell's palette row with each choice's swatches and the preview tiles; the shell's standard Data colours row stays hidden, as createApp keeps no data palette for it (DEF-036). The class controls read the `\documentclass[…]{.labforge}` line of `main.tex` and write it through the editor, so that undo reverts them; they follow the line when it changes elsewhere (typing, undo, a recovered draft) and are disabled when it is absent. Files shows the report as one folder tree with a Show hidden files option.

The editor checks source 180 ms after typing pauses. This checks syntax, framework command keys and values, the bibliography option, and plain file arguments against the report's files without starting TeX. It marks the exact source range with the shell's diagnostics (`showProblems`: the underline and its tooltip on hover) and puts marks in the optional minimap. Build PDF runs TeX once on request; its diagnostics retain file and line, with a command token when TeX supplies one. A warning that names an input line gets the file TeX was reading then, from the build log, so a warning inside an `\input` file points to that file. Build marks appear only when the editor still holds the text that was built and clear on the next edit. The last build error remains in the status bar after its transient message expires, until a successful build or cancellation. The PDF header shows Building, Build succeeded, Build failed with the last preview where available, or Preview out of date.

`mathpreview on|off` in Terminal, or Math preview in View › Editor, controls a local preview beside the cursor after a 300 ms pause in `\myformula`, `\myformula*`, common math environments, or math delimiters. It starts off, does not build a PDF, and hides when the editor loses focus, the selection moves outside math, or the document scrolls. KaTeX renders supported expressions and `\ce`; unsupported commands such as `\qty` say why the quick preview is unavailable. The PDF remains the full TeX rendering.

On macOS and Windows, `commandlanguage on` in Terminal enables temporary English keyboard input after a backslash in the main editor. The previous input source returns after the character that ends the command name is inserted, including `{` or `[`, or when the editor loses focus. `commandlanguage off` disables this preference; it starts off. The change uses the system input source, not a character substitution. The renderer sends source-switch requests without waiting; Electron starts the switch before dispatching the backslash to the editor. On Windows the app selects an installed English keyboard layout for its window and restores the previous layout at the end of the command.

| Files tree rule | Behaviour |
|---|---|
| Order | Visible folders, visible files, then hidden entries, each by name |
| Hidden entries | Dot files and folders, including `.labforge.cls` and `.settings.tex`, plus LaTeX intermediates |
| Locked entries | `main.tex`, `.labforge.cls`, `.settings.tex`, `.labforge.json`, `.latexmkrc` and the standard folders cannot be removed or renamed; `data/references.bib` cannot be renamed, and the attempt is a warning in Messages |
| Content indicator | A pencil marks editable text and a crossed pencil marks read-only text. The lock badge separately means a required path |
| Context menu | File: Open (`Edit in LabForge` for `main.tex`), Show in Finder, Rename…, Move to Trash; an image, plot or table file also has Insert in editor; folder: Add files…, Show in Finder, Rename…, Move to Trash |
| External change | The working folder of a saved report is watched; a changed open text file is imported silently, or the user is asked when its editor holds edits |

The plots and tables panes are the shell's generator pane (`forge-shell/app/generator-pane`): the options on the left and Code and Preview tiles beside them. LabForge gives it the options, the code they write, the patch that keeps hand edits, the reading of hand-edited code and the PDF pages of the preview (`source/app/generator-host.ts`). Incomplete options show their message under the options and leave the code as it is, and a change of tab size does not re-indent code already written. In Tree view, a plot or table `.tex` file has a separate application-action group in its context menu: insert in editor, copy insertion command, copy default reference, and copy TeX source. The last action leaves out the generator settings comment.

## 5. Navigation

| Centre view | Pointer | Wheel | Pinch | Pan | Zoom | Keyboard | Drag |
|---|---|---|---|---|---|---|---|
| Editor | Selection; Option-click adds a cursor | Scrolls | `none` | Scrolls | `View › Zoom in`, `Zoom out`, `Actual size` | CodeMirror defaults, Tab indents, Enter after `\begin{name}` adds `\end{name}`, `⇧⌘\` jumps between `\begin` and `\end` | Shift-Option-drag selects a column |
| PDF preview | Selects text under the pointer | Scrolls; with ⌘ or a mouse wheel zooms at the pointer | Zooms at the pointer | Two-finger scroll, drag or middle drag | Double click or Space fits the width; `+` and `−` zoom | Page Up, Page Down, Home, End change page | Moves the view; the splitter resizes the tile |
| Supporting text view | Selects text and places the caret | Scrolls the file | none | none | Editor zoom controls | CodeMirror editing for writable files | Header drag reorders right-hand views; divider drag resizes adjacent views |
| Plots and Tables preview | As the PDF preview, without box zoom | As the PDF preview | As the PDF preview | As the PDF preview | Double click or Fit; a plot is shown whole, a table to its width | none | Moves the view |

## 6. Actions

The registry is `source/app/menu-definition.ts`. The order is File, Edit, View, Document, Help, with the native menus of macOS supplied by the shell. A report-only action is disabled on the welcome screen, and Save, Show project contents, Build and Cancel build also require the desktop application.

| Menu | Action ID | Label | Shortcut | Checked when |
|---|---|---|---|---|
| File | `file.new`, `file.open` | New report, Open… | `CmdOrCtrl+N`, `CmdOrCtrl+O` | |
| File | `file.new-plain` | New plain LaTeX file | none | |
| File | `file.recent.<n>`, `file.recent.clear` | Open recent › the last ten reports opened or saved, Clear menu (desktop) | none | |
| File | `file.save`, `showContents`, `showInFinder`, `exportZip`, `file.close` | Save, Show project contents, Show file in Finder (File Explorer on Windows), Export as ZIP…, Close | `CmdOrCtrl+S`, none, none, none, `CmdOrCtrl+W` | |
| Edit | `edit.undo`, `edit.redo` | Undo, Redo | `CmdOrCtrl+Z`, `CmdOrCtrl+Shift+Z` | |
| Edit | `edit.cut`, `edit.copy`, `edit.paste`, `edit.selectAll` | Cut, Copy, Paste (roles, keys left to text fields), Select all (run by LabForge: the Terminal, the editor or the focused field) | `CmdOrCtrl+X`, `CmdOrCtrl+C`, `CmdOrCtrl+V`, `CmdOrCtrl+A` | |
| Edit | `edit.toggleComment`, `joinLines`, `sortLines`, `trimWhitespace` | Toggle comment, Join lines, Sort lines, Trim trailing whitespace | `CmdOrCtrl+/`, none | |
| Edit | `edit.find`, `edit.replace`, `edit.findNext`, `edit.findPrevious`, `edit.goToLine` | Find…, Replace…, Find next, Find previous, Go to line… | `CmdOrCtrl+F`, `Alt+CmdOrCtrl+F` on macOS and `CmdOrCtrl+H` on Windows, `CmdOrCtrl+G`, `CmdOrCtrl+Shift+G`, `CmdOrCtrl+L` | |
| View | `view.zoomIn`, `view.zoomOut`, `view.actualSize` | Zoom in, Zoom out, Actual size: they step Settings › Editor › Font size, shared by every editor; the toolbar's Fit is Actual size | `CmdOrCtrl+=`, `CmdOrCtrl+-`, `CmdOrCtrl+1` | |
| View | `view.inspector`, `view.bottomPanel` | Show inspector, Show bottom panel | `CmdOrCtrl+I`, `CmdOrCtrl+J` | Visible |
| View | `pdf`, `pdfFollow`, `wrapText` | PDF preview (shows or hides the preview), PDF follows cursor, Wrap text | `CmdOrCtrl+Alt+P`, none, `CmdOrCtrl+Shift+W` | `pdf` while the preview is shown, `pdfFollow`, `wrapText` while on |
| View | `editor.*`, `foldAll`, `unfoldAll` | Editor submenu: options, Brackets, Caret, Highlight, Tab size, Fold all, Unfold all | none | Option on |
| View | `files.hidden` | Show hidden files | none | Shown |
| View | `themeDark`, `themeLight` | Appearance › Dark, Light | none | Current appearance |
| Document | `build`, `cancelBuild`, `showInPdf`, `revealPdf`, `buildOnSave` | Build PDF, Cancel build, Show in PDF, Show PDF in Finder (File Explorer on Windows), Build on save | `CmdOrCtrl+Shift+B` on Build PDF, and on Cancel build while a build runs; `CmdOrCtrl+Alt+R` on Show PDF in Finder | `buildOnSave` while on |
| Document | `document.insights` | Insights… (the shell's `openDialog`, kind `info`, with its review table) | none | |
| Help | `about`, `about.whatsNew`, `about.shortcuts`, `about.licenses`, `writingHelper`, `about.updates` | About LabForge (not on macOS desktop), What's new…, Keyboard shortcuts…, Licenses…, Writing helper…, Check for updates… | none | |

Every standard item is built with the shell's `standardItem()` (the zooms with `zoomItems()`), so its label and key are the shell's. Help is the shell's `helpMenu()` with Writing helper added before Check for updates…. The update check reads the releases of `ioanniskostoulis/SK-LabForge` (`identity.repository`); in the packaged desktop app **Update and restart** installs the DMG or the SK Forge setup through the shell's `registerUpdater`, and closes the window through the usual unsaved-report check first. At most once a day a newer release is noted in Messages.

Shortcut tiers: `tests/app/menu-definition.test.ts` runs the shell's `checkShortcuts` over the whole menu on both platforms, with and without a running build, with no exclusions. Build and Wrap text take app-tier keys (`appShortcut`); Build and Cancel build are one toggle, so Cancel build takes Build's key only while a build runs.

Settings › Editor (how the editor looks) and Settings › Editing (Indentation, Saving, Spelling) are the shell's: every editor (the LaTeX editor, the files beside it and the Plots and Tables code) uses `editorPreferenceExtension` and follows each row at once, with the shell's styles (`shell-editor`). LabForge keeps its LaTeX folding ranges (`latexFoldRange`) and its minimap, which marks the problems; Math preview and English input for LaTeX commands are its own rows, in a section of Settings › Editing (`source/app/editor-settings.ts`). Saving writes Trim trailing whitespace and Final newline into the editor as one undoable edit, and writes each file with the line ending it had on disk (a new file takes Line ending). Completion is the shell's `CompletionRegistry` with LabForge's sources: environment names (the open ones first after `\end{`), files and citations matched anywhere in the name, labels, keys and values in `[…]`, commands after `\`, and `my…` commands without the backslash; taking a command leaves the caret in its first `{}`. Editor options are preferences and remain enabled on the welcome screen.

With Spell check on, the desktop editor marks misspelled prose with the shell's spell check (`editorSpelling`), over the prose LabForge finds (`spell-check.ts`). The English and Greek Hunspell dictionaries are the shell's (copied from `forge-shell/assets/spelling` to `Resources/spelling`); the operating system spellchecker is off. Right-clicking a marked word or pressing Shift F10 offers up to eight suggestions, closest first, then Add to dictionary (kept for every report in `spelling-words.txt` in the app's settings folder) and Ignore (until LabForge quits). LaTeX commands, comments, labels, optional keys, citations, file paths and math are excluded; an unclosed `$`, `$$`, `\(`, `\[` or math environment hides only the rest of its line, and closed math never runs past a blank line. Spell checking and source diagnostics scan text locally without starting TeX; Build PDF is the explicit TeX run. The browser preview has no desktop spelling bridge.

| Toolbar group | Buttons | Tooltip text |
|---|---|---|
| Edit | Undo, Redo | Action name with the shortcut from the registry |
| Clipboard | Cut, Copy, Paste | As above |
| View | Zoom out, Zoom in, Fit (Actual size) | As above |
| Insert families | Title, Structure, Maths, Figures, References, Custom commands (toolbar groups of `createApp`; Figures and Custom commands follow the report with `setFamilyTools`) | Family name; each item writes its framework command at the cursor or around the selection |
| Search | Search commands (shell `createToolSearch`) | Finds every indexed command available to the report by name, syntax, description, example or package; scrolls all matches |

The toolbar has no formatting buttons, and Build PDF stays in the inspector. Insert families and the search are disabled while no report is open. While main.tex has no LabForge class line, the families are disabled with a tip that says so, and the search lists standard LaTeX only.

## 7. Terminal

The catalogue is `source/app/commands.ts`. Descriptions follow the imperative form of the shell, and `help <command>` gives the forms.

| Command | Syntax | Example | Scope | Runs on welcome | Cancellable | Output |
|---|---|---|---|---|---|---|
| Shared commands | `new`, `open`, `recent [number]`, `save`, `close`, `settings`, `autosave`, `undo`, `redo`, `goto <line>[:<column>]`, `find <text>`, `replace <text> <with>`, `zoom in\|out\|actual`, `panel <pane>`, `inspector [on\|off\|left\|right]`, `theme <appearance>`, `about`, `version`, `changes`, `shortcuts`, `licenses`, `help`, `terminal`, `history`, `clear` | `zoom in` | The shell's `sharedCommands()` for the documents and updates blocks and the editor environment: `save`, `close`, `undo`, `redo`, `zoom`, `goto`, `find` and `replace` need a report | All but those eight | No | Each runs its menu action (`runSharedCommand`); preferences answer with the shell's sentences |
| `pdf` | `pdf [follow [on\|off]]` | `pdf follow on` | Document | No | No | One sentence |
| `tabs` | `tabs` | `tabs` | App | Yes | No | Numbered list of open reports; `No report project tabs open.` when empty |
| `tab` | `tab <number>` | `tab 2` | Document | No | No | One sentence |
| `editor` and each option | `editor [<option>] [on\|off]`, `wrap [on\|off]`, `brackets [<option>] [<value>]` | `editor view minimap on` | App | Yes | No | Listing with `[on]` and `[off]` or one sentence |
| `hidden`, `files` | `files [hidden [on\|off]]` | `files hidden on` | App; the listing is document | Hidden form only | No | Numbered list or one sentence |
| `preset`, `language`, `bibliography` | `preset [<name>]` (`<name>` comes from `.settings.tex`) | `preset thesis` | Document | No | No | One sentence |
| `latex` | `latex [<topic>]`, `latex packages`, `latex new <name> <arguments> <body>` | `latex packages` | Document | No | No | Topic list, active package declarations or command entry |
| `plots`, `tables`, `plot`, `table` | `plot add function <expression> [<range>]`, `table add <file> <range> [<sheet>...]`; `plot` and `table` also give `list` and `remove`, made by the shell's `itemCommand` | `plots` | Document | No | No | Numbered listing or the line to write in `main.tex` |
| `build`, `cancel` | `build`, `cancel` | `build` | Document | No | Yes, with Ctrl+C | One sentence |
| `status` | `status` | `status` | Document | No | No | One sentence |
| `insights` | `insights` | `insights` | Document | No | No | Words, characters and characters without spaces, then the files counted |

Aliases accepted and not listed in help: `<command> -h`, `<command> --help` and `<command> ?`. The welcome overview lists File (`new`, `open`, `recent`, `tabs`), View, Editor, Help and Console only; a document-only command answers `Open a report project first.` `panel` also takes `terminal`, `plots`, `tables` and `messages`. A bare `theme` reports the appearance, which the shared syntax does not yet accept. Autosave applies to saved reports; untitled reports remain available through crash recovery until they are saved or discarded. Health history stays on this device.

## 8. Messages

| Event | Kind | Text | Object link | Standing key |
|---|---|---|---|---|
| A build finishes | Info or Error | `PDF built.` or the first TeX error, then each diagnostic | None | None |
| TeX diagnostics | Warning or Error | The diagnostic line | `file:line` selects the token or line in `main.tex`, or opens another report file | None |
| TeX tools are missing at launch | Warning | Names the missing tools and the download address; editing and saving still work | `Download TeX` opens the download page | `tex-missing` |
| Plots or tables whose data changed or is missing | Warning | Names them and asks for a regeneration | None | `generated-data-stale` |
| Old `custom.tex` files in a report | Warning | Names the files and where their contents move | None | `legacy-custom-files` |
| A rename is refused | Error | Sentence from the shell (`Enter a name.`) | None | None |
| A locked file is renamed or removed | Warning | Names who finds the file by name | None | None |
| A preview fails to build | Error | The build error, once until a build succeeds | None | None |
| A file changed outside LabForge | Info | The file was imported | None | None |

Each open report has a session Message log. Visible Messages marks problems as seen. When the bottom panel is hidden, new problems remain in the status bar; clicking the count opens Messages.

## 9. Persistence

| Value | App preference | Document | Session only |
|---|---|---|---|
| Appearance, inspector visibility, side and width, bottom panel visibility and height, Terminal font size | Yes (`labforge.settings`) | | |
| Editor preferences (the shell's store, shared with the other Forge apps: caret, brackets, highlight, gutter, view, text, font size, line height, dictionary); LabForge's own `editor` object (math preview, English input for commands) | Yes | | |
| Show hidden files (`files.showHidden`, default off) | Yes | | |
| Plots and Tables shares (`generatorOptionsShare`, default a third; `generatorCodeShare`, 0.25 to 0.75, default 0.5) | Yes | | |
| Report name, builder, class options, imported files, preamble fold (`foldPreamble` in `.labforge.json`) | | Yes | |
| Active tab, selected pane, PDF split width, Terminal transcript, Messages, undo history, options of Plots and Tables | | | Yes |
| Window size and position | Not remembered | | |

The earlier top-level `editorWrap` value is carried into `editor.wrap`. `restore` validates every key and falls back to the default.

## 10. Verification

| View or flow | How to reach it | What to confirm |
|---|---|---|
| Welcome and Terminal help | `npm run web`, then `help` | Banner; only `new`, `open`, `recent`, `tabs`, the editor options, `files hidden`, `inspector`, `panel`, `theme`, `font`, the Help commands, `clear`, `help` and `history`; inactive inspector at 35% opacity |
| Open report | New report | Tab, dirty dot, inspector, editor, status bar, Messages |
| Menus | File, Edit, View, Document, Help | Order, labels, shortcuts and enabled states with and without a report |
| Dark, Light | `theme dark`, `theme light` | Accents, legible text |
| Narrow window | 420 px wide | The centre column clips to its bounds; the welcome buttons wrap |
| Information dialogs | Help menu | Wordmark, version, numbered rows, Close |
| Build, Save, Open, native menus, document icon | Packaged macOS application | Needs the desktop application; not available in the preview |
| TeX warning | `?tex-missing` appended to the preview address | One warning with the Download TeX link |

Platform checks: macOS packaged application by hand; Windows by the automated build, installer check and launch screenshot.
