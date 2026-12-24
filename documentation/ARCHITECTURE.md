# Architecture

LabForge is a LaTeX report workspace on the shared `forge-shell` frame. Running and releasing it are in [Development](DEVELOPMENT.md).

## Parts

| Folder | Holds |
|---|---|
| `source/app` | The renderer: the editor, PDF preview, inspector, Terminal commands, the Plots and Tables panes and the LaTeX reading behind completion and checks. It also runs in a browser. |
| `source/desktop` | The Electron main process and preload: report folders, native dialogs, builds, and the input source switch. |
| `source/engine` | Logic without Electron or UI: report folders and ZIP (`project-archive.ts`, `archive.ts`), the TeX build and its diagnostics, SyncTeX, spreadsheets, and the table and plot writers. |
| `assets/framework` | `labforge.cls`, the report class each report carries. |
| `assets/templates/report` | The files of a new report. |

## Data flow

1. A report is a folder. New reports are made from the template in a temporary folder; the first save copies it to the chosen `.lfg`.
2. The desktop process reads and writes the folder. The renderer asks for files through the preload API, and refuses paths that leave the report.
3. `source-index.ts` reads `main.tex` into labels, files, headings and commands, which completion, the outline, checks and the inspector's document rows use. A row writes its change back through the editor, so Undo reverts it.
4. A build runs `latexmk` with XeLaTeX or LuaLaTeX. Intermediates go to `.build/`; a report in a synced folder builds in a copy in its scratch folder and only `main.pdf` comes back (`engine/build-folder.ts`); `main.pdf` is drawn with PDF.js; diagnostics keep their file and line; SyncTeX links source and page.
5. The table and plot writers turn a spreadsheet range into a `.tex` file whose first comment line holds its settings and a hash of the data, which is how a changed source is noticed.

## What the shell provides

The frame, menus, tabs, welcome screen, inspector parts, Terminal, Messages, status bar, Settings, Help, autosave and recovery, spell checking, the update check and the build and packaging scripts. [Adoption](ADOPTION.md) lists each LabForge module against the shell part it uses.

## The report class

`labforge.cls` is the source of the commands. `source/app/framework-commands.ts` and `settings-reference.ts` describe them to the editor and Help, and tests keep them in step with the class. Its behaviour is documented in [the report class reference](user/FRAMEWORK.md); the table writer in `source/engine/generators.ts` writes the table format described there.
