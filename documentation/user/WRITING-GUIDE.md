# Writing guide

How to write a lab report or thesis in LabForge. It assumes no LaTeX. The [report class reference](FRAMEWORK.md) has every command, key and setting.

## The shape of a report

A new report holds this in `main.tex`:

```latex
\documentclass[preset=default, language=greek]{.labforge}

\begin{document}

\end{document}
```

The first line chooses the style and language. The part before `\begin{document}` is the preamble: settings and your own commands go there. The text goes between `\begin{document}` and `\end{document}`.

| Option | Choices |
|---|---|
| `preset` | `default`, `report`, `thesis`, or a style you add to `.settings.tex` |
| `language` | `greek`, `english` |
| `fontsize` | `10pt` unless you say otherwise, from `8pt` to `20pt` |
| `bibliography` | Write the word to use references |
| `bib-style` | `numeric` unless you say otherwise, `harvard`, `apa`, `ieee`, `chem-acs`, `chem-rsc` |

## LaTeX in five rules

1. A command starts with `\`. Its content goes in `{braces}` and its options in `[brackets]`.
2. A blank line starts a new paragraph. Extra spaces and single line breaks are ignored.
3. `%` starts a comment. Write `\%` for a percent sign, and likewise `\&`, `\#` and `\_`.
4. Mathematics inside a sentence goes between dollar signs: `$E = mc^2$`.
5. `~` is a space that does not break, as in `25~mL`.

## Title

For a lab report:

```latex
\myreport[
    header      = LABORATORY REPORT,
    title       = Titration of a weak acid,
    author      = A. Author \\ B. Author,
    conducted   = 3 March 2027,
    institution = Department of Chemistry,
]
```

A thesis uses `\mythesis` with `title`, `subtitle`, `author`, `supervisor`, `degree`, `institution`, `place` and `date`. Only the keys you give are printed. A value with a comma goes in braces.

## Headings and text

```latex
\mysection[label=intro]{Introduction}
The aim of the experiment is described in this section.

\mysubsection{Apparatus}
\begin{itemize}
    \item A burette of 50~mL.
    \item A pH meter.
\end{itemize}
```

Use `enumerate` instead of `itemize` for a numbered list. For two columns, put `\begin{multicols}{2}` and `\end{multicols}` around the text.

## Units and numbers

Write quantities with their unit, so spacing is right everywhere:

```latex
The solution holds \qty{0.100}{\mole\per\litre} of acid.
The mass was \qty{2.5}{\gram}, with $n = \num{12.5 \pm 0.3}$.
```

## Mathematics and chemistry

```latex
\myformula[label=henderson]{\mathrm{pH} = \mathrm{p}K_a + \log\frac{[\mathrm{A^-}]}{[\mathrm{HA}]}}

\myreaction[label=neutral]{CH3COOH + NaOH -> CH3COONa + H2O}

\myformula*{\Delta G^\circ = -RT \ln K}
```

`\myformula` is numbered and `\myreaction` takes a chemical formula numbered R1, R2 and so on. In both, `&` aligns rows and `\\` ends one, and every row gets its own number; `\nonumber` at the end of a row leaves it without one. With a star, `\myformula*` and `\myreaction*`, nothing is numbered. A star on a heading works the same way: `\mysection*{Abstract}` has no number and is not in the table of contents. Chemistry inside a sentence is `\ce{H2O}`.

## Figures

Add the image to `graphics/`, then write:

```latex
\myfigure[caption=The apparatus before the first run., width=0.6]{setup.png}
```

`width` is a share of the column or a length such as `8cm`. Several files make one row, each subcaption in its own braces:

```latex
\myfigure[caption={The indicator.}, subcaption={{Before}, {After}}]{before.png, after.png}
```

A figure, plot or table stands where you write it. `place=top` and `place=bottom` put it at the top or foot of a column, as in a journal, and the text goes on around it. `place=span` runs it across all columns where it is written, `place=span-top` and `place=span-bottom` put it across all columns at the top or foot of a page, and `place=wrap` lets text run beside it. `caption-width=0.8` gives a small image a wide caption.

## Tables

The **Tables** pane makes a table file from a spreadsheet. To write one by hand, make `tables/yields.tex`:

```latex
\begin{labtable}{l c r}
    \tablehead{Sample & Mass (g) & Yield (\%)}
    A1 & 2.013 & 87.0 \\
    A2 & 2.026 & 94.0 \\
\end{labtable}
```

and place it in the text:

```latex
\mytable[caption={Mass and yield of each sample.}]{yields}
```

## Plots

The **Plots** pane writes a plot file from a spreadsheet range, a function or points into `plots/`. Place it with:

```latex
\myplot[caption=Absorbance against concentration., width=0.9]{absorbance}
```

Plot styles for the whole report are settings such as `plot-colors` and `plot-grid`.

## References

A figure, plot or table with a caption is numbered and has a label from its file name: `fig:setup`, `plot:absorbance`, `tab:yields`. Formulas, reactions and headings take `label=`.

```latex
As \myref{tab:yields} shows, the yield rose (\myref{fig:setup}).
\myref{henderson} gives the pH, and the reaction is \myref{neutral}.
```

`\myref` writes the name and the number. In Greek it writes the accusative; use `\myref[nom]{...}` when the thing is the subject of the sentence.

## Bibliography

Add `bibliography` to the class line, or turn it on in the inspector. Put the entries in `references.bib`:

```bibtex
@book{atkins,
  author    = {Atkins, Peter and de Paula, Julio},
  title     = {Physical Chemistry},
  publisher = {Oxford University Press},
  year      = {2014},
}
```

Cite with `\cite{atkins}` and write `\mybibliography` where the list belongs, normally before `\end{document}`.

References are numbered. For Harvard, add `bib-style=harvard` beside `bibliography` on the class line; `apa`, `ieee`, `chem-acs` and `chem-rsc` work the same way. Harvard cites as (Atkins and de Paula, 2014) and `apa` as (Atkins & de Paula, 2014); `chem-acs` and `chem-rsc` use a superscript number after the punctuation. To name the author in your sentence, write `\textcite{atkins}`.

## Table of contents

Write `\mytableofcontents` after the title. It lists your sections, appendices and bibliography with their pages; `\mytableofcontents[depth=1]` lists sections only.

## Nomenclature

List your symbols and abbreviations before the introduction:

```latex
\begin{mynomenclature}
    \mysymbol{DP}{degree of polymerisation}
    \mysymbol{FOS}{fructooligosaccharides}
\end{mynomenclature}
```

It prints its own heading, Nomenclature, and lines the meanings up after the widest symbol.

## Appendices

Write them after the last section:

```latex
\myappendix[label=raw]{Raw data}
```

They are lettered A, B and so on, and `\myref{raw}` writes Appendix A.

## Style

Change the whole report with `\labforgesetup` in the preamble:

```latex
\labforgesetup{margin=2.5cm, line-spread=1.3, plot-grid=major}
```

To keep a style under a name, add a `\labforgepreset{<name>}{<keys>}` block to `.settings.tex` and choose it with `preset=<name>`. Do not leave a blank line inside the keys.

## Your own commands

Define one in the preamble. The comment above it becomes its description in LabForge:

```latex
% A bold vector, used as \vect{v}.
\newcommand{\vect}[1]{\mathbf{#1}}
```

## When a build fails

Open **Messages**, click the first error and fix that line, then build again. Later errors often come from the first. Common causes are a missing `}` or `$`, a `%`, `&` or `_` written without `\`, a file name that does not match, and a label that does not exist (shown as `??`).
