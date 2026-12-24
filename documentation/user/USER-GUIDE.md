# User guide

LabForge writes LaTeX reports and builds their PDF. What you see in the editor is the code that is built: the tools help you write it and there are no formatting buttons.

## Install TeX

Building needs a TeX distribution: [MacTeX](https://tug.org/mactex/) on macOS or [MiKTeX](https://miktex.org/download) on Windows. LabForge checks for `latexmk`, `biber` and the report's builder when it starts, and says in Messages what is missing. Restart LabForge after installing.

The smaller BasicTeX also works. Add `latexmk`, `biber` and `extsizes` to it with `tlmgr install`.

A report kept in a cloud folder (OneDrive, iCloud Drive, Dropbox or Google Drive) builds in a copy in LabForge's temporary folder, because the sync client would lock or upload TeX's intermediate files while they are written. Only `main.pdf` goes back into the report. The copy is kept while the report is open, so later builds only copy what changed, and is removed when you close it. A report elsewhere whose folder refuses TeX's files builds the same way. There is nothing to set.

## Start or open a report

- **New report** opens an untitled report from the template. Nothing is written to disk until you save.
- **Open…** opens a `.lfg` report. Dropping a report on the window opens it too.
- **File › Save** asks for a name and place the first time. **File › Autosave** saves a named report for you.
- If LabForge closes unexpectedly, it offers the unsaved reports at the next start.

**File › New plain LaTeX file** starts a file without the LabForge class. You choose the class and packages; the insert buttons and the Document choices need the LabForge class, so they are off.

Each open report has its own tab. [Report format](FILE-FORMAT.md) says what a report holds.

## Write

Write the report in `main.tex`. The [writing guide](WRITING-GUIDE.md) teaches the commands, and the [report class reference](FRAMEWORK.md) lists all of them.

- Type `\` or `my` to complete a command; labels, citations, file names and keys complete inside braces and brackets.
- The toolbar inserts titles, headings, formulas, figures and references at the cursor.
- **Search commands** at the right of the toolbar finds a command by what it does.
- Hover a command to read its entry. **Help › Writing helper…** lists the class options, settings and commands; `helper` in the Terminal opens it too.
- Mistakes are underlined while you type. Hover one to read it.
- To rename a label, use **Edit › Replace…** so its references change with it.
- **Document › Insights…** counts words and characters, in the text a reader sees and in the source. Select text first to count it too. The text count is an estimate: math, references and table cells are left out, captions and footnotes count.
- **Settings › Editing** turns on spell checking (English and Greek) and the formula preview.

## Set up the document

The **Document** section of the inspector sets the name, style preset, language, font size, paper size, plot colours, bibliography and reference style. Turn on **Bibliography** to choose a **Reference style**; **Settings › General** sets the style and paper new reports start with. For a paper of your own choose **Custom** and type its width and height. Each choice edits the code of `main.tex`, so Undo reverts it. The **Outline** section lists the headings, standard ones such as `\section` included; click one to go to it. Starred headings show no number, and appendices show theirs as in the PDF.

## Add files

Use **Files** in the inspector to add images, make folders and rename files, or drop files on the list. Images go in `graphics/`, in a subfolder if you like: write `\myfigure{photo.png}` for `graphics/setup/photo.png`, or `\myfigure{setup/photo.png}` when two subfolders hold a `photo.png`. Right click an image, plot or table to insert it in the text. Other text files open beside `main.tex`.

## Make tables and plots

1. Keep the spreadsheet in the folder that holds the report file.
2. Open the **Tables** or **Plots** pane at the bottom.
3. Choose the source, sheet and range. A plot can also draw a function or typed points.
4. Check the preview, save the file, and write the `\mytable` or `\myplot` line shown.

The result is an ordinary `.tex` file that you may edit. When the spreadsheet changes, LabForge says so; regenerate the file to read the new data.

## Build and read the PDF

- **Build PDF** (in the inspector or the Document menu) builds `main.pdf`. The same key cancels a running build.
- **Preview PDF** shows it beside the text. **View › PDF follows cursor** keeps your line in view, and **Document › Show in PDF** jumps to it.
- Click a link in the preview to follow it: web and mail addresses open outside LabForge, references and citations move the preview to their place.
- **Document › Build on save** builds whenever you save.
- Problems appear in **Messages**; click one to go to its line.
- **Open PDF** and **Show PDF in Finder** (File Explorer on Windows) hand the PDF to you.

If a build fails, the last good PDF stays in the preview.

## Share a report

**File › Export…** writes the report as one ZIP file. To send only the result, send `main.pdf`.

## Terminal

The **Terminal** pane at the bottom runs the same actions as text. Type `help` for the list and `help <command>` for one command.
