<picture>
  <source media="(prefers-color-scheme: dark)" srcset="documentation/images/wordmark-dark.svg">
  <img src="documentation/images/wordmark-light.svg" alt="SK LabForge">
</picture>

# SK LabForge

Lab reports and theses in LaTeX, without the setup pain.

## What it does

- **Ready report class:** start a Greek or English report or thesis from a styled template and write with short commands for figures, tables, formulas and references.
- **Editor that knows your report:** complete commands, file names, labels and citations, and see mistakes marked before you build.
- **PDF beside the text:** build with one key, preview the PDF next to the source and open a build problem at its line.
- **Tables from spreadsheets:** turn a range of an Excel, CSV or OpenDocument file into a LaTeX table, with units and chemical formulas written for you.
- **Plots from data:** draw plots from a spreadsheet range, a function or typed points, and refresh them when the data changes.
- **One file per report:** keep the text, images, plots, tables and settings together in a `.lfg` report that also builds without LabForge.

## Get it

Download from the [latest release](https://github.com/ioanniskostoulis/SK-LabForge/releases/latest).

| Platform | Requirements | File | First launch |
|---|---|---|---|
| macOS | macOS 13 or later, Apple silicon | `SK-LabForge-v<version>.dmg` | The application is not signed: right click it and choose **Open**, or allow it in System Settings › Privacy & Security. |
| Windows | Windows 10 or later, 64-bit | `SK-LabForge-v<version>.exe` | The setup is not signed: SmartScreen may ask for **More info**, then **Run anyway**. |

To build PDFs, install a TeX distribution: [MacTeX](https://tug.org/mactex/) on macOS or [MiKTeX](https://miktex.org/download) on Windows. LabForge uses its `latexmk`, `biber` and XeLaTeX or LuaLaTeX. Writing and saving work without it.

## First five minutes

1. Start LabForge and choose **New report**.
2. Type a heading between `\begin{document}` and `\end{document}`, such as `\mysection{Introduction}`, and a few sentences under it.
3. Choose the language and the style under **Document** in the inspector.
4. Choose **File › Save** and give the report a name.
5. Choose **Build PDF**, then turn on **Preview PDF** to read the result beside the text.

## Learn more

- [User guide](documentation/user/USER-GUIDE.md)
- [Writing guide](documentation/user/WRITING-GUIDE.md): LaTeX for lab reports and theses
- [Report class reference](documentation/user/FRAMEWORK.md): every command and setting
- [Report format (.lfg)](documentation/user/FILE-FORMAT.md)
- [Keyboard shortcuts](documentation/user/SHORTCUTS.md)
- [Changelog](CHANGELOG.md)

## Credits and license

LabForge is designed and directed by Ioannis Kostoulis and builds on these works, detailed in [NOTICE.md](NOTICE.md):

- [forge-shell](https://github.com/ioanniskostoulis/SK-forge-shell) provides the frame: menus, tabs, panels, Terminal, dialogs and Settings.
- [CodeMirror](https://codemirror.net/) is the source editor.
- [PDF.js](https://mozilla.github.io/pdf.js/) draws the PDF preview.
- [KaTeX](https://katex.org/) draws the formula preview while you type.
- [SheetJS](https://sheetjs.com/) reads spreadsheet files.
- [Electron](https://www.electronjs.org/) runs the desktop application.

LabForge is licensed under the GNU General Public License, version 2 or later ([LICENSE](LICENSE)). The LabForge and SK LabForge names, logo and icon are not granted by it.

## Building from source

See [Development](documentation/DEVELOPMENT.md) to run, test and package LabForge.
