# Changelog

## 2.5.5

- On forge-shell 2.10.1. The bottom panel is now called the console (**View › Show console**).
- **Settings › Terminal** is now **Settings › Console**, with options to show times, warnings and results in Messages; errors are always listed.
- The inspector and the console slide in over the stage.
- Double-clicking the word SETTINGS in the Settings window's title puts the window back at its default size and place.
- The dots and arrows that show a selection's spaces and tabs stay in place on a wrapped line with indent guides.
- The icons have tighter corners.
- 2.5.4 had no installers; its changes are in this release.

## 2.5.4

- The inspector's Outline lists the bibliography where `\mybibliography` (or `\printbibliography`) is written, with no number, as the PDF prints it: References (Βιβλιογραφία), or its `title=`. It is listed only when the `bibliography` option is on.
- A figure, plot or table with `place=span-top`, `span-bottom`, `top` or `bottom` in columns keeps the document's text colour. Before, it took the colour of the text running where its page or column broke, so a table that landed inside a `\textcolor{red}{...}` sentence came out red.

## 2.5.3

- Show in Finder (File Explorer on Windows) sits beside Build PDF and Open PDF in the Build section.
- When one heading of a table wraps onto more lines, the other headings sit halfway down it instead of on its first line. `header-align = top`, `middle` or `bottom` in `\labforgesetup` sets this for every table, and `header-align=` on `\mytable`, or Header alignment in the table generator, for one table. The rows below keep to the line grid.
- Starred forms work as in LaTeX. `\mysection*`, `\mysubsection*` and `\mysubsubsection*` give a heading with no number, no label and no line in the table of contents. `\myformula*` and `\myreaction*` align their rows on `&` with no numbers.
- `\myreaction` with rows split by `\\` numbers each row, R1, R2, as `\myformula` does, with `label=r` giving `r[1]`, `r[2]`; `\nonumber` leaves a row out. A reaction written before with a ΔH or conditions row now needs `\nonumber` on that row to keep one number.
- `\myequation` is removed: write `\myformula*`. Insert › Maths offers Unnumbered formula in its place.
- A star on a command that has no starred form (`\myfigure*`, `\myappendix*`) warns and is ignored, rather than being read as the content; a `\label` inside a formula or reaction row warns that `label=` names the rows.
- The class has a nomenclature: `\begin{mynomenclature}` with one `\mysymbol{symbol}{meaning}` per line prints an unnumbered Nomenclature heading (Ονοματολογία in Greek) and the symbols with their meanings lined up after the widest one, on the line grid. `title=` changes or removes the heading and `width=` sets where the meanings start. A `main.tex` that defines its own `mynomenclature` or `\mysymbol` keeps them.

## 2.5.2

- `place=span-top` puts a figure, plot or table at the top of the page it is written on when the text before it still fits there, else at the top of the next page; it never goes above a title.
- Table smart formatting keeps mutation codes (Y429N, R360K) and cells of hyphens (`--`) as written, and sets ratios of symbols (`k_cat/K_m`) and Greek subscripts (`GluFru_ν`) as math.
- The class declares `\molar` (M), `\calorie` (cal), `\cfu` (CFU), `\enzymeunit` (U), `\basepair` (bp), `\rpm`, `\ppm`, `\ppb`, `\psi` and `\angstrom` (Å); a table with mM, kcal, CFU/mL or U/mg builds without declaring them in `main.tex`.

## 2.5.1

- On forge-shell 2.9.13. **Settings › Inspector** offers tree guide styles, and inspector groups start folded.
- Tooltips are reworded to one formal style.

## 2.5.0

- On forge-shell 2.9.11. **Settings › Inspector** sets the inspector's side and width, and Settings' pages are in three groups. The inspector and the bottom panel slide in and out as drawers, and the inspector keeps its place when it redraws, folds a section or shows another part. On a new install exports start at 600 dpi (High); a resolution already chosen in **Settings › Export** is kept. Cmd+I shows or hides the inspector from inside an editor too. **Help › Cite and support…** shows how to cite LabForge.
- A report in a OneDrive, iCloud Drive, Dropbox or Google Drive folder builds again: it builds in a copy in LabForge's temporary folder, so the sync client never holds TeX's files mid-build, and only `main.pdf` goes back into the report. Jumping between the PDF and the source works as before, and the copy is removed when the report closes; copies left by a crash are removed at the next start.
- A report whose own folder refuses TeX's files (a network drive or a sync tool LabForge does not know) builds again in the copy by itself.
- A plot's **Source** lists the spreadsheets by name, then **Function** and **Points** after a line, with **Other file…** last; **Sheet** lists the sheets in the file's order, then **Auto**.
- **Builder**, **Preview PDF** and **Plot colours** are greyed with no report open, like the other Inspector rows.

## 2.4.0

- On forge-shell 2.8.8. Empty generator fields show **None**.


## 2.3.7

- On forge-shell 2.8.6. The table of **Document › Insights…** looks and sorts like every other table.
- A second click on a menu's or panel's button closes it, and a panel also closes when the focus moves elsewhere.
- LabForge keeps its settings, state and drafts in the SK Forge folder, with the other Forge apps; an older folder is moved once. **Settings › General › App data** shows the folder, clears the cache and deletes the app's data, after asking.
- Lists of choices follow one order: values by size, a fixed set with the most used first, names from A to Z.

## 2.3.6

- `place=span-top` and `place=span-bottom` put a figure, plot or table across all columns at the top or foot of a page. Several with the same place stack in order. In a one-column report they work like `top` and `bottom`. Blocks still waiting when the columns end go to the top or foot of that page, or of the next one.
- A file in a subfolder can be named without its folder: `\myfigure{photo.png}` finds `graphics/setup/photo.png`, and the same works in `plots/` and `tables/`. A name that two subfolders share gets a warning asking for the folder. LabForge writes the hidden list of names, `.labforge-files.tex`, before each build. It is not saved in the report.
- `subcaption` takes only `subcaption={{Before}, {After}}`, each text in its own braces. The old form `subcaption={Before, After}` stops the build with a message that shows the new one, and the editor marks it. Choosing `subcaption` in the key list writes one `{}` for each file.
- The key list, the card that explains a command and `latex <command>` in Terminal give each key in one line, with its values and its default.
- The lists of files, labels, citations and keys open as soon as you type `{`, `[` or `, `. Files in subfolders are offered by name, with their folder beside them.
- On macOS, **Show project contents** opens the inside of the report in a Finder window of its own, with `main.tex` selected.
- On forge-shell 2.7.41.

## 2.3.5

- On macOS, a report that you move to another folder while it is open continues there with your unsaved text; before, only a renamed one did, and Save asked where the report was. If it goes to another drive or the Trash, LabForge says so, keeps your text, and Save asks where it is.
- On Windows, a report renamed in its folder is still followed. For one moved to another folder, use the question that Save asks: opening it from its new place opens it as another report.
- On forge-shell 2.7.41.

## 2.3.4

- Saving a report with an edited supporting file, such as `references.bib`, works again: it stopped with "Could not save" and left the report unsaved (DEF-144).
- A report that you rename in Finder or Explorer while it is open continues under its new name. If you move it to another folder, LabForge says so, keeps your text, and Save asks where the report is now (DEF-145).
- The right side of the status bar follows the view you last used: the line, column and selection in an editor, or the page and zoom in the PDF preview.
- Open and save dialogs open in the folder where you last used them, after a restart too.
- **Open recent** follows a report that you rename in its folder, and drops one that was moved away or deleted.
- The box around the control with the focus shows only while you move with the arrow keys.
- Five more date formats, and new defaults for a first install: dates as 13/12/2026, autosave after 5 minutes and Spell check on. Settings you already have stay as they are.
- The toolbar's Custom commands menu lists only the commands your report defines, and is greyed out while there are none. Write them in the preamble, or type `latex new` in Terminal.
- **Edit › Rename label…** and the Terminal command `relabel` are gone: **Edit › Replace…** changes a label and its references.
- The caret of the main editor follows **Settings › Editor › Caret style** (block and underline too), and its line numbers stand as far from the text as in the supporting files.
- On forge-shell 2.7.39.

## 2.3.3

- A paper width or height typed in another unit is saved in it: type `17cm` in the Inspector and the class line reads `paper-size=17cm x 250mm`, so the report still shows 17 cm when you open it again. Reports in millimetres stay in millimetres.
- **Settings › General › Formats** sets how numbers and dates are written, in every Forge app: `12345.67`, `12 345,67`, the system's format and more. Numbers are typed in the chosen format too: with `12345,67` chosen, `60,5` is taken and `60.5` is refused, and the app says which format to use. LaTeX source, saved files and Terminal commands keep the decimal point.
- Width, Height and Row height in Plots and Tables, and the counts of Insights, follow the chosen number format. Expressions, domains and points are code and keep the decimal point.
- Long words, such as web addresses, no longer run out of tips, dialogs and other boxes.
- The card that explains a command, and the math preview, are drawn like every other floating box, with a quiet line between their parts in Dark and Light.
- Commands in the completion list have the same kind of icon, and their notes line up in a column.
- Pointing at a link in the PDF preview shows the hand and the address, without a box around the link (DEF-133).
- Settings opens in the middle of the LabForge window every time, at the size you gave it last.
- On forge-shell 2.7.36.

## 2.3.2

- `place=top` and `place=bottom` put a figure, plot or table whole at the top or foot of a column, as in a journal: the text fills the rest of the column, and a paragraph goes on in the next one, in the middle of a sentence if need be. Several blocks with the same place stack there while they fit. In a one-column report they use the top and foot of the page.
- `place` is shorter: `top`, `bottom`, `span`, `wrap` and `wrap-left`. Without it a block stands where you write it, so `place=here` is no longer needed; it still works. `place=float` now means `bottom`, and the build log says so.
- A wrapped figure at the end of a page with no paragraph after it no longer stops the build, and one that waits for the next page follows the first paragraph there instead of the second.
- `caption-width` in `\myfigure`, `\myplot` and `\mytable` sets how wide one caption is: a length, or a fraction of the column. A small image can have a wide caption: `width=0.3, caption-width=0.8`.
- Links in the PDF preview work: a web address opens in your browser and a mail address in your mail app, and a reference, citation or footnote mark moves the preview to its place. Cmd-click (Ctrl-click on Windows) still finds the source of that spot.
- The two example cards of the splash are in English and fill their space.
- `\mytableofcontents` prints a table of contents: sections, subsections, appendices and the bibliography, with their pages and a link to each. `depth=1` or `depth=2` shortens it. It is in the toolbar under Structure, and its heading follows your section titles.
- The bibliography and appendix headings start at the left margin, where the section numbers stand, instead of leaving room for a number. Where sections are centred, they stay centred.
- The sample code behind the welcome page has the editor's own text size and line height, and follows them when you change them in Settings.
- Selecting text in the PDF preview marks the text as it is printed: the highlight is as wide and high as each line, with no gaps and no strip at the left edge (DEF-129).
- Select all in the PDF preview selects only the PDF, not the Terminal and the rest of the window, and Copy then takes every page, also those not scrolled to yet.
- A paper width or height typed in another unit stays in it: type `17cm` in the Inspector and it shows 17 cm, while the report keeps millimetres.
- A second click on a drop-down field closes its list, and lists and menus close when you click elsewhere.
- Settings opens a little smaller, at 740 by 540; a size you set yourself is kept.
- On forge-shell 2.7.33.

## 2.3.1

- In the desktop app **Settings** opens in a window of its own, which you can move and resize and which keeps its size and place. A double-click on its title bar returns it to its default size. A wider window shows more of a long Terminal command.
- **Restore defaults…** at the bottom of Settings puts the settings of this page or of every page back to their defaults, after asking which.
- The dots of the Health chart and of the colour preview in Settings stay round and reach the right edge at every width.
- ACS and RSC references are cited with superscript numbers after the full stop or comma, not with [1]. `\textcite{key}` writes the author with the number, and page numbers are kept.
- Under APA, `\cite{key}` puts the citation in brackets with &, as in (Patel & Lee, 2024). `\textcite{key}` still writes Patel and Lee (2024).
- IEEE joins three or more numbers in a row, as in [1]–[3].
- Harvard names both authors when there are two, as in (Patel and Lee, 2024), and writes et al. from three. Its list follows *Cite Them Right*: Patel, A. and Lee, B. (2023) ‘Title’, *Journal*, 14(3), pp. 20–29. It shows only the year when an entry also has a month.
- IEEE, ACS and RSC lists print an entry's `shortjournal`, such as J. Chem. Educ., when references.bib has one. Wrapped lines start beside the number, not under it, and the lists follow the report's `indent`, as the numbered, Harvard and APA lists do.
- RSC lists number 1, 2, 3 without brackets and leave out article titles, with the DOI only when an entry has no page numbers.
- ACS lists include the DOI and name ten authors before et al.
- Numbers in the reference list are in the normal font, not bold, and DOIs use the text font.
- With `section-numbers = false`, headings start at the margin instead of leaving room for a number: sections, appendices and the bibliography's heading alike.
- On macOS, **View › Toggle full screen** is listed with its own key, Fn + F.
- On forge-shell 2.7.31.

## 2.3.0

- **Document › Insights…** counts the words and characters of a report: the text a reader sees, the source, and the selection when there is one. Files added with `\input` count too. Type `insights` in the Terminal for the same counts.
- **Paper size** in the inspector sets the page: A3 to A6, B4, B5, Letter, Legal, or Custom with your own width and height. In the class line it is `paper-size=a5` or `paper-size=170mm x 240mm`. **Settings › General** sets the paper new reports start with.
- **Reference style** in the inspector chooses how references look: numbered, Harvard, APA, IEEE, ACS or RSC. Numbered stays the default. In the class line it is `bib-style=harvard` beside `bibliography`. **Settings › General** sets the style new reports start with.
- **File › New plain LaTeX file** starts a `main.tex` without the LabForge class, for any class and packages you have installed.
- A folder whose `main.tex` does not use the LabForge class opens and builds without LabForge adding its own files to it. Search and completion offer standard LaTeX there, the insert buttons are off, and it is no longer taken for Greek. Adding or removing the class line switches, and a build then adds the class the line names.
- `\myappendix{Title}` starts Appendix A, Appendix B and so on, set like a section without a number; `\myref` names them.
- The Outline lists standard headings such as `\section` and `\subsection` too. A starred heading shows only its title, and an appendix and its subsections show the number the PDF prints.
- The bibliography's heading looks like a section without a number, and follows the capitals of your section titles.
- Type `helper` in the Terminal to open the Writing helper.
- The sample report behind the welcome page is in English and no longer starts with a section heading.
- On forge-shell 2.7.29. After LabForge updates itself on macOS, Spotlight no longer lists its helper apps.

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
