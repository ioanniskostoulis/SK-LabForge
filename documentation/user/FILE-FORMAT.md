# Report format (.lfg)

A LabForge report is a folder whose name ends in `.lfg`. macOS shows it as one file. LabForge edits it in place: there is no hidden copy.

## Contents

| Path | Holds |
|---|---|
| `main.tex` | The report text |
| `references.bib` | Bibliography entries |
| `graphics/` | Images |
| `plots/` | Plot files |
| `tables/` | Table files |
| `.settings.tex` | The style presets of this report, yours to edit |
| `.labforge.cls` | The report class |
| `.latexmkrc` | Build settings for `latexmk` |
| `.labforge.json` | The report's name and builder |
| `main.pdf` | The built PDF, after a build |
| `.build/` | Intermediate files of a build; not written for a report in a cloud folder, which builds in a copy |

On Windows, the folder also holds `desktop.ini` and a `.lfgproj` file to open it by double click. They are not part of the report.

Names that begin with a dot are hidden unless **View › Show hidden files** is on. `.labforge-files.tex` is one of them: LabForge writes it before each build so that a figure, plot or table file in a subfolder can be named without the folder, and it is not saved in the report file.

## What cannot be changed

- `main.tex`, `.settings.tex`, `.labforge-files.tex`, `.labforge.cls`, `.latexmkrc`, `.labforge.json` and the folders `graphics/`, `plots/` and `tables/` cannot be renamed or removed in LabForge.
- `references.bib` cannot be renamed, because the class reads it by that name.
- LabForge replaces `.labforge.cls` with its own copy when they differ, on opening and before a build. Do not edit it; set styles in `.settings.tex`.

## Spreadsheets

Tables and plots read spreadsheets (`.xlsx`, `.xlsm`, `.xls`, `.xlsb`, `.ods`, `.csv`) from the folder that holds the report. LabForge only reads them. The generated file keeps the data, so the report still builds without the spreadsheet.

## Building without LabForge

On any computer with a TeX distribution, run `latexmk main.tex` in the report folder.

## ZIP export and older reports

**File › Export…** writes the report as a single ZIP file. Unzip it into a folder whose name ends in `.lfg` and LabForge opens it.

A `.lfg` file from an earlier version of LabForge is a ZIP file. Opening it converts it to a folder and keeps the original beside it as `<name>.lfg.zip`. Earlier reports with `settings.tex` and `labforge.cls` are renamed to the dotted names when opened. Reports in the older `src/` and `zds/` layouts are moved over by hand.
