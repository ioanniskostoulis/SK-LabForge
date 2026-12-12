# Changelog

## 2.2.6

- The sample report behind the welcome page is in English and no longer starts with a section heading.

## 2.2.5

- References can follow Harvard or another style: add `bib-style=harvard` (or `apa`, `ieee`, `chem-acs`) beside `bibliography` on the class line. Numbered stays the default. Harvard cites as (Atkins et al., 2014).
- The bibliography's heading looks like a section without a number, and follows the capitals of your section titles.
- `\myappendix{Title}` starts Appendix A, Appendix B and so on, set like a section without a number; `\myref` names them.
- The Outline lists standard headings such as `\section` and `\subsection` too.
- Type `helper` in the Terminal to open the Writing helper.

## 2.2.4

- On forge-shell 2.7.28. The Terminal has no Clear button; type `clear` to empty it.

## 2.2.3

- On forge-shell 2.7.27. The Greek line of the dedication in About joins its two halves with a long dash.

## 2.2.2

- On forge-shell 2.7.26. Number fields and value edit boxes are right-aligned with fixed-width digits, and the status line separates values with commas.
- The status bar shows the report's name once, not twice.
- The repository page is written for users, with a user guide, a LaTeX writing guide, the report format and LabForge's keys under documentation/user/.

## 2.2.1

- On forge-shell 2.7.20. Autosave is quiet: it no longer posts "Report saved.", rechecks references or starts Build on save, so the status bar stays as it was while you type. File › Save and Save as… still do all three, and a failed autosave is still reported.
- After a crash, relaunching LabForge right away offers the unsaved reports at once instead of after 15 seconds.

## 2.2.0

- On forge-shell 2.7.19. Autosave, recovering unsaved reports after a crash, the question when closing with unsaved changes, the window's edited mark and dropping a report on the window now work as in the other Forge apps.
- A recovered report opens with its recovered text, not the file on disk.
- File › New window, and View › Next tab and Previous tab.
- The PDF preview can be shown and hidden (Alt+Cmd+P), and Show PDF in Finder (Alt+Cmd+R) opens the folder that holds it.
- Plot defaults join the last \labforgesetup instead of adding a new one.
- Settings › Editing holds indentation, saving and spelling; Undo and Redo from the menu and Cmd+Z reach the report.

## 2.0.20

## 2.0.19

## 2.0.18

## 2.0.17

## 2.0.16

## 2.0.15

## 2.0.14

## 2.0.13

## 2.0.12

## 2.0.11

## 2.0.10

## 2.0.9

## 2.0.8

## 2.0.7

## 2.0.6

## 2.0.5

- On forge-shell 2.7.11. Plots and Tables are the shell's panes: the Code tile has find and replace.
- Options that are not complete show what is missing and leave the code as it is; changing the tab size no longer re-indents plot code.
- The plot palettes are the new data palettes. A report that names an earlier one still builds, in the colours of the closest.
- View › Select all also works from the macOS menu on the editor, the files beside it and the Terminal.
- The PDF preview's header and the editor's Find bar look like the other Forge apps'.

## 2.0.4

- Settings › General › Plot colours is the shell's own Data colours row, with each palette's colours and a preview of them; the choice is kept in the frame's settings, and one made before moves over once.

## 2.0.3

- On forge-shell 2.7.9. The inspector is Build, Document, Files and Outline, laid out like every Forge app.
- Settings › Editor now changes the LaTeX editor, the files beside it and the Plots and Tables code at once; View › Zoom steps its Font size.
- Saving trims trailing spaces and ends the file with one line break as Settings › Editor says, and keeps each file's line ending.
- Completion takes the shell's look and keys: environments, files, citations, labels, keys and commands, with the caret in the braces.
- An Outline of the report's headings.
- Language, Preset and Font size follow the class line after a recovered draft.
- A report opened after changing Settings › Editor shows the change at once; spell check no longer waits for the next change.
- Minimap also shows beside a file and in the Plots and Tables code.
- Settings › General › Plots › Plot colours shows each palette's colours and a preview of them.
- New file and New folder in Files open the new entry ready to rename; a second, slower click on a selected name renames it.
- File › Export… saves the report as a ZIP.
- Tooltips, context menus and file dialogs follow Settings › General › Appearance, not the system's.
- The packaged app shows its splash again.

## 2.0.2


## 2.0.1

## 2.0.0

- The first release under the new numbering, on forge-shell 2.7.4. Earlier history is not carried over.
