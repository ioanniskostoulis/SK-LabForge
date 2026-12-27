// Licensed under the GNU General Public License v2 or later. See LICENSE.
// Builds the specimen documents in tests/tex with assets/framework/labforge.cls, the way a project builds
// without the app: the class next to the document and a plain latexmk run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { temporaryFolder } from "./temporary-folder.mjs";

const texbin = ["/Library/TeX/texbin", "/opt/homebrew/bin", "/usr/local/bin"].find(dir => existsSync(join(dir, "latexmk")));
const env = { ...process.env, ...(texbin ? { PATH: `${texbin}${delimiter}${process.env.PATH ?? ""}` } : {}) };
const installed = !spawnSync("latexmk", ["-v"], { env }).error && !spawnSync("xelatex", ["--version"], { env }).error;

function build(name) {
  const folder = temporaryFolder("labforge-class-");
  cpSync("tests/tex", folder, { recursive: true });
  cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
  cpSync("assets/templates/report/settings.tex", join(folder, ".settings.tex"));
  const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", `${name}.tex`],
    { cwd: folder, env, encoding: "utf8", timeout: 240_000 });
  return { status: run.status, log: readFileSync(join(folder, `${name}.log`), "utf8"), pdf: join(folder, `${name}.pdf`) };
}

// Font substitution notes from fontspec are expected; anything else is a defect in the class.
function problems(log) {
  return log.split(/\r?\n/).filter(line => /^!|Warning|Overfull|Underfull|undefined|multiply defined|^(?:LaTeX|Package|Class) .*Warning:/.test(line))
    .filter(line => !/Font shape|fontspec/.test(line));
}

for (const name of ["report-two-column", "thesis-one-column", "caption-keys", "column-blocks"]) {
  test(`${name} builds without errors, warnings or overfull lines`, { timeout: 300_000 }, t => {
    if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
    const result = build(name);
    assert.equal(result.status, 0, problems(result.log).join("\n"));
    assert.deepEqual(problems(result.log), []);
    assert.ok(existsSync(result.pdf));
  });
}

test("bib-style selects numbered, Harvard and APA references", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  const styles = [["", /\[1\], \[2\]/], [", bib-style=harvard", /\(Zed and Yu, 2020\), \(Adams, 2014\)[\s\S]*Yu/], [", bib-style=apa", /\(Zed & Yu, 2020\), \(Adams, 2014\)[\s\S]*Adams, A\. \(2014\)/]];
  for (const [option, expected] of styles) {
    const folder = temporaryFolder("labforge-bibliography-");
    cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
    writeFileSync(join(folder, "references.bib"), "@book{z, author={Zed, Zoe and Yu, Yan}, title={Last}, year={2020}}\n@book{a, author={Adams, Ann}, title={First}, year={2014}}\n");
    writeFileSync(join(folder, "main.tex"), `\\documentclass[bibliography${option}]{.labforge}\n\\begin{document}\n\\cite{z}, \\cite{a}.\n\\mybibliography\n\\end{document}\n`);
    const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 120_000 });
    assert.equal(run.status, 0, run.stdout.slice(-1500));
    if (spawnSync("pdftotext", ["-v"]).error) continue;
    const pdfText = spawnSync("pdftotext", ["-layout", join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout;
    assert.match(pdfText, expected, option);
    assert.match(pdfText, /^\s*Βιβλιογραφία$/m, "the heading has no number");
    if (option) continue;
    // The class's own list, not biblatex's: the entry starts at the report's indent (0.5in) after its number.
    const html = spawnSync("pdftotext", ["-bbox", join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout;
    const entry = /xMin="([\d.]+)"[^>]*>\[1\]<\/word>\s*<word xMin="([\d.]+)"[^>]*>Zoe</.exec(html);
    assert.ok(entry && Math.abs(entry[2] - entry[1] - 36) < 1.5, "numbered entries use the report's indent");
  }
});

test("each reference style cites and lists as its guide says", { timeout: 600_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const authors = count => Array.from({ length: count }, (_, index) => `Name${String.fromCharCode(65 + index)}, Al`).join(" and ");
  const bib = `@article{z, author={Zed, Zoe and Yu, Yan}, title={Fast Reactions}, journal={Journal of Chemical Education}, shortjournal={J. Chem. Educ.}, doi={10.1000/z}, volume={14}, number={3}, pages={20--29}, month=mar, year={2023}}
@article{a, author={Adams, Ann and Brown, Bo and Cole, Cy}, title={Slow Reactions}, journal={Nature Chemistry}, volume={12}, pages={1--9}, year={2021}}
@article{m, author={${authors(22)}}, title={Many Hands}, journal={Nature Chemistry}, volume={13}, pages={1--9}, year={2022}}
`;
  const superscript = [/First\.1 Again,1 then\. Both\.1,2 Range\.1–3/, /Zed and Yu1 , Adams et al\.2 and NameA et al\.3/, /Page\.1, p\.? 12/, /J\. Chem\. Educ\./];
  const styles = {
    "chem-acs": [...superscript, /\(1\) Zed, Z\.; Yu, Y\. Fast Reactions\. J\. Chem\. Educ\. 2023, 14, 20–29\. DOI: 10\.1000\/z\./, /NameI, A\.; NameJ, A\.; et al\. Many Hands/],
    "chem-rsc": [...superscript, /References 1 Z\. Zed and Y\. Yu, J\. Chem\. Educ\., 2023, 14, 20–29\. 2 A\. Adams/, /A\. NameU and A\. NameV/],
    ieee: [/First \[1\]\. Again \[1\], then\. Both \[1\], \[2\]\. Range \[1\]–\[3\]\./, /Mar\. 2023\. doi: 10\.1000\/z/, /Zed and Yu \[1\], Adams et al\. \[2\]/, /\[1\] Z\. Zed and Y\. Yu, “Fast reactions,” J\. Chem\. Educ\./, /\[3\] A\. NameA et al\./],
    harvard: [/First \(Zed and Yu, 2023\)/, /Zed and Yu \(2023\), Adams et al\. \(2021\)/, /Adams, A\., Brown, B\. and Cole, C\. \(2021\) ‘Slow Reactions’, Nature Chemistry, 12, pp\. 1–9\.[\s\S]*and NameV, A\. \(2022\)[\s\S]*Zed, Z\. and Yu, Y\. \(2023\) ‘Fast Reactions’, Journal of Chemical Education, 14\(3\), pp\. 20–29\. Available at: https ?: ?\/\/doi\.org\/10\.1000\/z\./],
    apa: [/First \(Zed & Yu, 2023\)\. Again \(Zed & Yu, 2023\), then\./, /Named Adams et al\. \(2021\), NameA et al\. \(2022\), and Zed and Yu \(2023\)/, /Page \(Zed & Yu, 2023, p\. 12\)/, /Adams, A\., Brown, B\., & Cole, C\. \(2021\)\. Slow reactions[\s\S]*… NameV, A\. \(2022\)[\s\S]*Zed, Z\./],
  };
  for (const [style, expected] of Object.entries(styles)) {
    const folder = temporaryFolder("labforge-style-");
    cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
    writeFileSync(join(folder, "references.bib"), bib);
    writeFileSync(join(folder, "main.tex"), `\\documentclass[language=english, bibliography, bib-style=${style}]{.labforge}\n\\begin{document}\nFirst \\cite{z}. Again \\cite{z}, then. Both \\cite{z,a}. Range \\cite{z,a,m}.\n\nNamed \\textcite{z,a,m}.\n\nPage \\cite[12]{z}.\n\\mybibliography\n\\end{document}\n`);
    const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 120_000 });
    assert.equal(run.status, 0, run.stdout.slice(-1500));
    const text = spawnSync("pdftotext", ["-layout", join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout.replace(/\s+/g, " ");
    for (const pattern of expected) assert.match(text, pattern, style);
    if (spawnSync("pdffonts", ["-v"]).error) continue;
    // Bold is the heading, the ACS year and the RSC volume; numbers and DOIs use the text font.
    const fonts = spawnSync("pdffonts", [join(folder, "main.pdf")], { encoding: "utf8" }).stdout;
    assert.doesNotMatch(fonts, /DejaVu/, style);
  }
});

test("appendices are lettered in the report's language, with their subsections, equations and references", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  for (const [language, word, first, second] of [["english", "Appendix", "A", "B"], ["greek", "Παράρτημα", "Α", "Β"]]) {
    const folder = temporaryFolder("labforge-appendix-");
    cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
    writeFileSync(join(folder, "main.tex"), String.raw`\documentclass[language=${language}]{.labforge}
\labforgesetup{number-depth=2}
\begin{document}
\mysection[label=sec]{Opening}
See \myref{raw}; \myref{raw, more}; \myref{eq}.
\myformula{a = b}
\myappendix[label=raw]{Rawdata}
\mysubsection{Inner}
\myformula[label=eq]{c = d}
\myappendix[label=more]{Moredata}
\end{document}
`);
    const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 120_000 });
    assert.equal(run.status, 0, run.stdout.slice(-1500));
    assert.deepEqual(problems(readFileSync(join(folder, "main.log"), "utf8")), []);
    if (spawnSync("pdftotext", ["-v"]).error) continue;
    const text = spawnSync("pdftotext", ["-raw", join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout.replace(/\s+/g, " ");
    for (const expected of [`${word} ${first}. Rawdata`, `${first}.I. Inner`, `(${first}.1)`, `${word} ${second}. Moredata`, `See ${word} ${first};`, `I. Opening`]) assert.ok(text.includes(expected), `${expected} in ${text}`);
  }
});

test("the bibliography and appendix headings start where the section numbers do, capitals included", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  for (const [language, section, references, appendix] of [["english", "Results", "References", "Appendix"], ["english", "RESULTS", "REFERENCES", "APPENDIX"], ["greek", "ΜΕΘΟΔΟΣ", "ΒΙΒΛΙΟΓΡΑΦΙΑ", "ΠΑΡΑΡΤΗΜΑ"]]) {
    const folder = temporaryFolder("labforge-plain-heading-");
    cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
    writeFileSync(join(folder, "references.bib"), "@book{z, author={Zed, Zoe}, title={Last}, year={2020}}\n");
    writeFileSync(join(folder, "main.tex"), String.raw`\documentclass[bibliography, language=${language}]{.labforge}
\begin{document}
\mysection{${section}}
\cite{z}
\mybibliography
\myappendix{Rawdata}
\end{document}
`);
    const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 120_000 });
    assert.equal(run.status, 0, run.stdout.slice(-1500));
    const html = spawnSync("pdftotext", ["-bbox", join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout;
    const left = word => Number(new RegExp(`xMin="([\\d.]+)"[^>]*>${word}<`).exec(html)?.[1]);
    for (const word of [references, appendix]) assert.ok(Math.abs(left(word) - left("I\\.")) < 1.5, `${word} at ${left(word)}, the number at ${left("I\\.")}`);
    assert.ok(left(section) > left("I\\.") + 10, "a numbered section still hangs its number");
  }
});

test("the bibliography and appendix headings are centred when the sections are", { timeout: 120_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const folder = temporaryFolder("labforge-centred-heading-");
  cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
  writeFileSync(join(folder, "references.bib"), "@book{z, author={Zed, Zoe}, title={Last}, year={2020}}\n");
  writeFileSync(join(folder, "main.tex"), String.raw`\documentclass[bibliography, language=english]{.labforge}
\labforgesetup{section-hang=false, section-center=true}
\begin{document}
\mysection{Results}
\cite{z}
\mybibliography
\myappendix{Rawdata}
\end{document}
`);
  const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 120_000 });
  assert.equal(run.status, 0, run.stdout.slice(-1500));
  const html = spawnSync("pdftotext", ["-bbox", join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout;
  const edges = word => { const box = new RegExp(`xMin="([\\d.]+)"[^>]*xMax="([\\d.]+)"[^>]*>${word}<`).exec(html); return [Number(box?.[1]), Number(box?.[2])]; };
  const width = Number(/<page width="([\d.]+)"/.exec(html)?.[1]);
  for (const [first, last] of [["I\\.", "Results"], ["References", "References"], ["Appendix", "Rawdata"]]) {
    const middle = (edges(first)[0] + edges(last)[1]) / 2;
    assert.ok(Math.abs(middle - width / 2) < 2, `${first} … ${last} is centred at ${middle} of ${width}`);
  }
});

test("headings start at the margin without section numbers, and every list follows the report's indent", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  for (const [style, indent, wide] of [["numeric", 50], ["ieee", 50], ["chem-acs", 50], ["chem-rsc", 50], ["ieee", 2, true]]) {
    const folder = temporaryFolder("labforge-indent-");
    cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
    writeFileSync(join(folder, "references.bib"), "@book{z, author={Zed, Zed}, title={Last}, year={2020}}\n");
    writeFileSync(join(folder, "main.tex"), String.raw`\documentclass[bibliography, language=english, bib-style=${style}]{.labforge}
\labforgesetup{margin=72bp, indent=${indent}bp, section-numbers=false}
\begin{document}
\mysection{Results}
\cite{z}
\mysubsection{Inner}
\myappendix{Rawdata}
\mybibliography
\end{document}
`);
    const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 120_000 });
    assert.equal(run.status, 0, run.stdout.slice(-1500));
    const html = spawnSync("pdftotext", ["-bbox", join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout;
    const left = word => Number(new RegExp(`xMin="([\\d.]+)"[^>]*>${word}<`).exec(html)?.[1]);
    for (const word of ["Results", "Inner", "Appendix", "References"]) assert.ok(Math.abs(left(word) - 72) < 1.5, `${style}: ${word} at ${left(word)}`);
    const entry = left(style === "numeric" || style === "ieee" ? "(?:Zed|Z\\.)" : "(?:Zed,|Z\\.)");
    if (wide) assert.ok(entry > 72 + 10, `the entry clears its number, at ${entry}`);
    else assert.ok(Math.abs(entry - 72 - indent) < 1.5, `${style}: entry at ${entry}`);
  }
});

test("individual margins and scientific number defaults work in a report", { timeout: 120_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  const folder = temporaryFolder("labforge-units-margins-");
  cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
  writeFileSync(join(folder, "main.tex"), String.raw`\documentclass[language=english]{.labforge}
\labforgesetup{margin=1in, margin-left=2in, margin-right=0.7in, margin-top=1.2in, margin-bottom=1.4in}
\begin{document}
\typeout{LF-LEFT:\the\dimexpr1in+\oddsidemargin\relax}
\num{12345} \qty{1}{\atm} \qty{2}{\mmHg} \qty{3}{\torr}.
\end{document}
`);
  const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 120_000 });
  assert.equal(run.status, 0, run.stdout.slice(-1500));
  assert.match(readFileSync(join(folder, "main.log"), "utf8"), /LF-LEFT:144\.54pt/);
  if (!spawnSync("pdftotext", ["-v"]).error) {
    const pdfText = spawnSync("pdftotext", [join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout;
    assert.match(pdfText, /12345 1 atm 2 mmHg 3 Torr/);
  }
});

test("a style added in settings.tex applies its values without changing the class", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  const folder = temporaryFolder("labforge-custom-style-");
  cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
  writeFileSync(join(folder, ".settings.tex"), `${readFileSync("assets/templates/report/settings.tex", "utf8")}\n\\labforgepreset{poster}{line-spread=2.0}\n`);
  writeFileSync(join(folder, "main.tex"), "\\documentclass[preset=poster,language=english]{.labforge}\n\\ExplSyntaxOn\\typeout{LABFORGE-SPREAD:\\tl_use:N \\l_lf_spread_tl}\\ExplSyntaxOff\n\\begin{document}Hello.\\end{document}\n");
  const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 120_000 });
  assert.equal(run.status, 0, run.stdout.slice(-1500));
  assert.match(readFileSync(join(folder, "main.log"), "utf8"), /LABFORGE-SPREAD:2\.0/);
  writeFileSync(join(folder, "main.tex"), "\\documentclass[preset=missing,language=english]{.labforge}\n\\begin{document}Hello.\\end{document}\n");
  const missing = spawnSync("xelatex", ["-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 120_000 });
  assert.notEqual(missing.status, 0);
  assert.match(missing.stdout, /Unknown preset/);
});

test("references name their kind in the language and case, and long tables repeat their header", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  // Page-number footers are dropped, so a phrase that runs onto the next page is still found.
  const text = pdf => spawnSync("pdftotext", ["-raw", pdf, "-"], { encoding: "utf8" }).stdout.replace(/\n\d+\n?\f/g, "\n").replace(/\s+/g, " ");
  const greek = text(build("report-two-column").pdf);
  for (const text of ["Σχήμα 1.1", "Σχήματα 1.1 και 1.2", "Αντίδραση R1.1", "Σχέση 1.1", "στον Πίνακα 1.1", "Ο Πίνακας 1.1", "του Πίνακα 2.1", "Ενότητα II", "Ενότητες I και I.I", "Πίνακα 1.1 και Αντίδραση R1.1", "Πίνακας 1.1 και Αντίδραση R1.1"])
    assert.ok(greek.includes(text), text);
  // The 45-row table continues in another column with its header repeated.
  assert.ok(greek.split("Sample Mass (g) Time (min) Yield (%)").length > 2, "repeated table header");
  const english = text(build("thesis-one-column").pdf);
  for (const text of ["Figure 1", "Reaction R1", "Equations 1 and 2", "Table 1 and Figure 1", "Table 1 and Reaction R1", "Equation 1 and Reaction R1", "Section I"])
    assert.ok(english.includes(text), text);
});

test("formula rows number independently and base references list the group", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const englishBuild = build("formula-groups");
  assert.equal(englishBuild.status, 0, problems(englishBuild.log).join("\n"));
  assert.deepEqual(problems(englishBuild.log), []);
  const english = spawnSync("pdftotext", ["-raw", englishBuild.pdf, "-"], { encoding: "utf8" }).stdout.replace(/\s+/g, " ");
  for (const text of ["Equations 1 and 2", "Equation 2", "The selected numbers are 1 and 2", "Equations 3 and 4", "Equation 5"])
    assert.ok(english.includes(text), text);
  const greekBuild = build("formula-groups-greek");
  assert.equal(greekBuild.status, 0, problems(greekBuild.log).join("\n"));
  assert.deepEqual(problems(greekBuild.log), []);
  const greek = spawnSync("pdftotext", ["-raw", greekBuild.pdf, "-"], { encoding: "utf8" }).stdout.replace(/\s+/g, " ");
  for (const text of ["Σχέσεις 1, 2 και 3", "Σχέση 2", "Οι αριθμοί είναι 1, 2 και 3", "Σχέσεις 4 και 5"])
    assert.ok(greek.includes(text), text);
});

test("side-by-side figures take subcaptions only when given, and their parts are referenced by letter", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const result = build("side-figures");
  assert.equal(result.status, 0, problems(result.log).join("\n"));
  assert.deepEqual(problems(result.log), []);
  const text = spawnSync("pdftotext", ["-raw", result.pdf, "-"], { encoding: "utf8" }).stdout.replace(/\s+/g, " ");
  for (const part of ["in Figure 1.1;", "Figure 1.1b,", "Figures 1.1a and 1.1b", "bare number is 1.1a.", "Figure 1.3b", "Figure 1.4a",
    "(a) Before (b) After, cleaned", "(a) Only the first (b)", "(a) Raw", "(b) Fitted", "Figure 1.4: The same plot twice."])
    assert.ok(text.includes(part), part);
  assert.doesNotMatch(text.split("Figure 1.1: ")[1].split("Figure 1.2: ")[0], /\(a\)/, "no letters without subcaption");
});

test("subcaption takes only {{Before}, {After}}; any other form is an error, and a wrong count a warning", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  const wrap = body => String.raw`\documentclass[language=english]{.labforge}
\begin{document}
${body}
\end{document}
`;
  const run = body => {
    const folder = temporaryFolder("labforge-subcaption-");
    cpSync("tests/tex/plots", join(folder, "plots"), { recursive: true });
    cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
    writeFileSync(join(folder, "main.tex"), wrap(body));
    const result = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 240_000 });
    const log = readFileSync(join(folder, "main.log"), "utf8").replace(/\n\(labforge\)\s+/g, " ");
    const text = existsSync(join(folder, "main.pdf")) && !spawnSync("pdftotext", ["-v"]).error
      ? spawnSync("pdftotext", ["-raw", join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout.replace(/\s+/g, " ") : "";
    return { status: result.status, log, text };
  };
  const form = /Package labforge Error: \\myfigure: subcaption needs each text in braces: subcaption=\{\{Before\}, \{After\}\}\./;
  const good = run(String.raw`\myfigure[caption=Two., subcaption={{Before}, {After}}]{example-image-a.png, example-image-b.png}`);
  assert.equal(good.status, 0, good.log.slice(-1500));
  assert.deepEqual(problems(good.log), []);
  if (good.text) assert.match(good.text, /\(a\) Before \(b\) After/);
  const empty = run(String.raw`\myfigure[caption=Two., subcaption={{}, {After}}]{example-image-a.png, example-image-b.png}`);
  assert.equal(empty.status, 0, empty.log.slice(-1500));
  if (empty.text) assert.match(empty.text, /\(a\) \(b\) After/);
  for (const old of ["{Before, After}", "{{Mass, time}, Yield}", "Before", "{{Before}, After}", "{{Before}, {After},}"]) {
    const result = run(String.raw`\myfigure[caption=Two., subcaption=${old}]{example-image-a.png, example-image-b.png}`);
    assert.notEqual(result.status, 0, old);
    assert.match(result.log, form, old);
  }
  const plot = run(String.raw`\myplot[caption=Two., subcaption={A, B}]{absorbance.tex, absorbance.tex}`);
  assert.match(plot.log, /Package labforge Error: \\myplot: subcaption needs each text in braces/);
  const many = run(String.raw`\myfigure[caption=Two., subcaption={{a}, {b}, {c}}]{example-image-a.png, example-image-b.png}`);
  assert.equal(many.status, 0, many.log.slice(-1500));
  assert.match(many.log, /\\myfigure has 3 subcaptions for 2 files;/);
  const few = run(String.raw`\myfigure[caption=Three., subcaption={{a}}]{example-image-a.png, example-image-b.png, example-image-c.png}`);
  assert.equal(few.status, 0, few.log.slice(-1500));
  assert.match(few.log, /\\myfigure has 1 subcaptions for 3 files; the extra ones are ignored, and a missing one shows only its letter\./);
});

test("side-by-side figures in Greek use Latin letters, work in and across columns, and warn about keys they cannot use", { timeout: 120_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  const folder = temporaryFolder("labforge-side-");
  cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
  writeFileSync(join(folder, "main.tex"), String.raw`\documentclass[language=greek]{.labforge}
\begin{document}
Βλέπε \myref{fig:pair[2]} και \myref{fig:pair[1], fig:pair[2]}.
\myfigure[label=fig:pair, caption=Δύο., subcaption={{α}, {β}, {γ}}]{example-image-a.png, example-image-b.png}
\myfigure[subcaption={{Μία.}}]{example-image-a.png}
\myfigure[width=0.7]{example-image-a.png, example-image-b.png}
\myfigure[place=wrap]{example-image-a.png, example-image-b.png}
\begin{multicols}{2}
Στη στήλη: \myref{fig:views[2]}. Σε όλο το πλάτος: \myref{fig:three}.
\myfigure[label=fig:views, caption=Δύο όψεις., subcaption={{Πάνω}, {Πλάγια}}]{example-image-b.png, example-image-c.png}
\myfigure[label=fig:three, place=span, caption=Τρεις.]{example-image-a.png, example-image-b.png, example-image-c.png}
Κείμενο μετά.
\end{multicols}
\end{document}
`);
  const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 120_000 });
  assert.equal(run.status, 0, run.stdout.slice(-1500));
  const log = readFileSync(join(folder, "main.log"), "utf8").replace(/\n\(labforge\)\s+/g, " ");
  assert.match(log, /\\myfigure has 3 subcaptions for 2 files; the extra ones are ignored, and a missing one shows only its letter\./);
  assert.match(log, /\\myfigure shows one file, so subcaption is ignored\./);
  assert.match(log, /The 2 images in this row are wider than the line together, so they are scaled to fit\./);
  assert.match(log, /place=wrap works for one figure or plot; this row is placed here\./);
  if (!spawnSync("pdftotext", ["-v"]).error) {
    const text = spawnSync("pdftotext", ["-raw", join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout.replace(/\s+/g, " ");
    assert.match(text, /Βλέπε Σχήμα 1b και Σχήματα 1a και 1b\./);
    assert.match(text, /Στη στήλη: Σχήμα 2b\. Σε όλο το πλάτος: Σχήμα 3\./);
  }
});

test("a heading after a figure or formula has the same space before it as after text", { timeout: 120_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const folder = temporaryFolder("labforge-heading-gap-");
  cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
  cpSync("tests/tex/tables", join(folder, "tables"), { recursive: true });
  writeFileSync(join(folder, "main.tex"), String.raw`\documentclass[language=english]{.labforge}
\begin{document}
Textlineabove.
\mysubsection{Afterext}
\myfigure[caption=Captionlast., width=0.2]{example-image-a.png}
\mysubsection{Afterfigure}
\myformula{x = y}
\mysubsection{Afterformula}
\end{document}
`);
  const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 120_000 });
  assert.equal(run.status, 0, run.stdout.slice(-1500));
  const html = spawnSync("pdftotext", ["-bbox", join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout;
  const bottom = word => Number(new RegExp(`yMax="([\\d.]+)"[^>]*>${word}<`).exec(html)?.[1]);
  const textGap = bottom("Afterext") - bottom("Textlineabove.");
  assert.ok(Math.abs(bottom("Afterfigure") - bottom("Captionlast.") - textGap) < 1, `figure ${bottom("Afterfigure") - bottom("Captionlast.")} vs text ${textGap}`);
  const formula = /yMax="([\d.]+)"[^>]*>\(1\)</.exec(html)?.[1];
  assert.ok(bottom("Afterformula") - Number(formula) <= textGap + 1, `formula ${bottom("Afterformula") - Number(formula)} vs text ${textGap}`);
});

test("captions align by kind and their line spacing follows the line spread", { timeout: 120_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const folder = temporaryFolder("labforge-caption-kinds-");
  cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
  cpSync("tests/tex/tables", join(folder, "tables"), { recursive: true });
  writeFileSync(join(folder, "main.tex"), String.raw`\documentclass[language=english]{.labforge}
\labforgesetup{line-spread=1.6, figure-caption-align=center, table-caption-align=right}
\begin{document}
Bodyone. Bodyfill text runs on long enough to fill the whole first line of this paragraph and continue onto the next one here.
Bodytwo.
\myfigure[caption=Shortcap., width=0.9]{example-image-a.png}
\myfigure[caption=Leftcap., caption-align=left, width=0.9]{example-image-a.png}
\myfigure[caption=Firstline words that are long enough to run onto a second caption line under this wide figure here. Secondline., width=0.9]{example-image-b.png}
\mytable[caption=Tablecap.]{yields.tex}
\end{document}
`);
  const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 120_000 });
  assert.equal(run.status, 0, run.stdout.slice(-1500));
  const html = spawnSync("pdftotext", ["-bbox", join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout;
  const box = word => { const m = new RegExp(`xMin="([\\d.]+)" yMin="([\\d.]+)" xMax="([\\d.]+)" yMax="([\\d.]+)">${word}<`).exec(html); return m && m.slice(1).map(Number); };
  const left = Math.min(...[...html.matchAll(/xMin="([\d.]+)"/g)].map(m => Number(m[1]))), right = Math.max(...[...html.matchAll(/xMax="([\d.]+)"/g)].map(m => Number(m[1])));
  const centre = (left + right) / 2, short = box("Shortcap."), figure = box("Figure");
  assert.ok(Math.abs((figure[0] + short[2]) / 2 - centre) < 2, "a figure caption is centred by figure-caption-align");
  assert.ok(box("Leftcap.")[0] < centre - 40, "the block's caption-align wins over figure-caption-align");
  assert.ok(Math.abs(box("Tablecap.")[2] - right) < 2, "a table caption is right-aligned by table-caption-align");
  const body = box("Bodytwo.")[3] - box("Bodyone.")[3], caption = box("Secondline.")[3] - box("Firstline")[3];
  assert.ok(Math.abs(caption / body - 0.75) < 0.02, `caption lines are 0.75 of body lines (${caption} / ${body})`);
});

test("a one-line formula or reaction takes one line of the grid", { timeout: 120_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const folder = temporaryFolder("labforge-math-lines-");
  cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
  writeFileSync(join(folder, "main.tex"), String.raw`\documentclass[language=english]{.labforge}
\begin{document}
Lineone fills the first line of this paragraph with enough words to wrap onto a second line of text here.
Linetwo.

\myformula{x = y}

Linethree.

\myreaction{N2 + O2 -> 2NO}

Linefour.
\end{document}
`);
  const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 120_000 });
  assert.equal(run.status, 0, run.stdout.slice(-1500));
  const html = spawnSync("pdftotext", ["-bbox", join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout;
  const base = word => Number(new RegExp(`yMax="([\\d.]+)"[^>]*>${word}<`).exec(html)[1]);
  const line = base("Linetwo.") - base("Lineone");
  assert.ok(Math.abs(base("Linethree.") - base("Linetwo.") - 2 * line) < 0.5, "a formula takes one line");
  assert.ok(Math.abs(base("Linefour.") - base("Linethree.") - 2 * line) < 0.5, "a reaction takes one line");
});

test("block-snap off gives figures and plots of any height the same space around them, and line keeps the grid", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const gaps = snap => {
    const folder = temporaryFolder("labforge-fit-");
    cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
    cpSync("tests/tex/plots", join(folder, "plots"), { recursive: true });
    const blocks = [0.31, 0.37, 0.43, 0.49].map((width, index) => String.raw`Beforetext${index}.

\myfigure[caption=Capfig${index}., width=${width}]{example-image-a.png}

Aftertext${index}.

`).join("\n") + String.raw`Beforetext4.

\myplot[caption=Capfig4., width=0.5]{absorbance.tex}

Aftertext4.

`;
    writeFileSync(join(folder, "main.tex"), String.raw`\documentclass[language=english]{.labforge}
\labforgesetup{block-snap=${snap}}
\begin{document}
${blocks}\end{document}
`);
    const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 240_000 });
    assert.equal(run.status, 0, run.stdout.slice(-1500));
    const html = spawnSync("pdftotext", ["-bbox", join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout;
    const pages = html.split("<page ");
    const at = word => { const page = pages.findIndex(text => text.includes(`>${word}<`)); return [page, Number(new RegExp(`yMax="([\\d.]+)"[^>]*>${word}<`).exec(pages[page])[1])]; };
    return [0, 1, 2, 3, 4].map(index => { const [page, caption] = at(`Capfig${index}.`), [next, after] = at(`Aftertext${index}.`); return page === next ? after - caption : null; }).filter(gap => gap !== null);
  };
  const exact = gaps("off"), snapped = gaps("line");
  assert.ok(exact.length >= 3, "at least three blocks share a page with the text after them");
  assert.ok(Math.max(...exact) - Math.min(...exact) < 0.3, `gaps with block-snap off: ${exact.join(", ")}`);
  assert.ok(Math.max(...snapped) - Math.min(...snapped) > 2, `snapped to the grid the gaps vary: ${snapped.join(", ")}`);
});

test("a heading stays on the page of a block that follows within its first lines", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const folder = temporaryFolder("labforge-keep-heading-");
  cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
  const filler = "Filler words fill the line of this paragraph so that each one takes several lines of the page and moves what follows down. ";
  const groups = Array.from({ length: 10 }, (_, index) => String.raw`${filler.repeat(3 + index)}

\mysubsection{Keephead${index}}
One line after the heading.

\myfigure[caption=Keepcap${index}., height=6cm]{example-image-a.png}
`).join("\n");
  writeFileSync(join(folder, "main.tex"), String.raw`\documentclass[language=english]{.labforge}
\begin{document}
${groups}
\end{document}
`);
  const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 240_000 });
  assert.equal(run.status, 0, run.stdout.slice(-1500));
  const pages = spawnSync("pdftotext", [join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout.split("\f");
  const page = word => pages.findIndex(text => text.includes(word));
  for (let index = 0; index < 10; index++)
    assert.equal(page(`Keephead${index}`), page(`Keepcap${index}.`), `heading ${index} and its figure share a page`);
});

test("back-to-back blocks add no blank line, and a table keeps its space under it", { timeout: 120_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const folder = temporaryFolder("labforge-block-gap-");
  cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
  mkdirSync(join(folder, "tables"));
  writeFileSync(join(folder, "tables", "small.tex"), String.raw`\begin{labtable}{l r}
\tablehead{Name & Value}
Lastrow & 1 \\
\end{labtable}
`);
  writeFileSync(join(folder, "main.tex"), String.raw`\documentclass[language=english]{.labforge}
\begin{document}
Lineone fills the first line of this paragraph with enough words to wrap onto a second line of text here.
Linetwo.

\myformula{a = b}

\myformula{c = d}

\mytable{small.tex}

\myformula{e = f}

Linethree.
\end{document}
`);
  const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 120_000 });
  assert.equal(run.status, 0, run.stdout.slice(-1500));
  const html = spawnSync("pdftotext", ["-bbox", join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout;
  const base = word => Number(new RegExp(`yMax="([\\d.]+)"[^>]*>${word.replace(/[()]/g, "\\$&")}<`).exec(html)[1]);
  const line = base("Linetwo.") - base("Lineone");
  assert.ok(Math.abs(base("(2)") - base("(1)") - line) < 0.5, "two formulas in a row are one line apart");
  assert.ok(base("(3)") - base("Lastrow") > 1.7 * line, "a formula after a table keeps the table's space");
});

test("a tall formula gets math-gap below, and above only after a line that runs over it", { timeout: 120_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const folder = temporaryFolder("labforge-math-gap-");
  cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
  writeFileSync(join(folder, "main.tex"), String.raw`\documentclass[language=english]{.labforge}
\begin{document}
Lineone starts a paragraph.\\
Fullline\hspace*{\fill}

\myformula{a = \frac{b}{c}}

Shortline.

\myformula{d = \frac{e}{f}}

Flatline.

\myformula{x = y}

Endline.
\end{document}
`);
  const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 120_000 });
  assert.equal(run.status, 0, run.stdout.slice(-1500));
  const html = spawnSync("pdftotext", ["-bbox", join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout;
  const base = word => Number(new RegExp(`yMax="([\\d.]+)"[^>]*>${word.replace(/[()]/g, "\\$&")}<`).exec(html)[1]);
  const line = base("Fullline") - base("Lineone"), gap = 0.25 * line;
  const near = (value, expected, message) => assert.ok(Math.abs(value - expected) < 0.5, `${message}: ${value} vs ${expected}`);
  near(base("(1)") - base("Fullline"), line + gap, "after a full line the space above stays");
  near(base("Shortline.") - base("(1)"), line + gap, "the space below a tall formula");
  near(base("(2)") - base("Shortline."), line, "after a short line there is no space above");
  near(base("(3)") - base("Flatline."), line, "a flat formula gets nothing above");
  near(base("Endline.") - base("(3)"), line, "a flat formula gets nothing below");
});

test("undefined named and ordinary references stay visibly unresolved and warn", { timeout: 120_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  const result = build("reference-undefined");
  assert.equal(result.status, 0);
  assert.match(result.log, /Reference `absent' on page .* undefined/);
  if (!spawnSync("pdftotext", ["-v"]).error) {
    const text = spawnSync("pdftotext", ["-raw", result.pdf, "-"], { encoding: "utf8" }).stdout.replace(/\s+/g, " ");
    assert.match(text, /unknown named reference is \?\?/);
    assert.match(text, /Reaction R1 and \?\?/);
    assert.match(text, /Plain reference: \?\?/);
  }
});

test("table columns take widths in brackets, wrap on the line grid, and natural gaps shrink to fit", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  const folder = temporaryFolder("labforge-table-widths-");
  cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
  cpSync("tests/tex/tables", join(folder, "tables"), { recursive: true });
  const head = String.raw`\tablehead{Δείγμα & $m(\ce{Sn})$ (\unit{\gram}) & $m(\ce{Bi})$ (\unit{\gram}) & wt\% Sn & wt\% Bi & at\% Sn & at\% Bi & $T_{\mathrm{liq}}$ & $T_{\mathrm{sol}}$ & $T_{\mathrm{solv}}$}`;
  const row = String.raw`K2 & 8.972 & 2.974 & 75.10\% & 24.90\% & 84.15\% & 15.85\% & 185.1 & 123.2 & — \\`;
  // Ten columns that ran 44 pt past the margin at 12 pt with fixed 1 em gaps.
  writeFileSync(join(folder, "tables", "natural.tex"), [String.raw`\begin{labtable}{l c c c c c c c c c}`, head.replace(/liq|sol(?!v)|solv/g, m => ({ liq: "liquidus,\\,exact", sol: "solidus,\\,exact", solv: "solvus,\\,exact" })[m]), row, String.raw`\end{labtable}`].join("\n"));
  // Weighted columns: the notes wrap onto two and three lines.
  writeFileSync(join(folder, "tables", "weighted.tex"), [String.raw`\begin{labtable}{l[0.5] r[0.6] l[2]}`, String.raw`\tablehead{Sample & Mass (\unit{\gram}) & Note}`,
    String.raw`A1 & 2.013 & short \\`, String.raw`A2 & 1.950 & a note long enough to need a second line in this column, and perhaps a third one too \\`, String.raw`A3 & 2.101 & short \\`, String.raw`\end{labtable}`].join("\n"));
  writeFileSync(join(folder, "tables", "long.tex"), [String.raw`\begin{labtable}{l[0.5] c r[1.5]}`, String.raw`\tablehead{Sample & Mass & Note}`,
    ...Array.from({ length: 70 }, (_, i) => `B${i + 1} & ${i}.5 & ${i % 7 ? "ok" : "a longer note that wraps onto another line of the grid in this column"} \\\\`), String.raw`\end{labtable}`].join("\n"));
  writeFileSync(join(folder, "tables", "bad.tex"), [String.raw`\begin{labtable}{l c[x]}`, String.raw`a & b \\`, String.raw`\end{labtable}`].join("\n"));
  writeFileSync(join(folder, "main.tex"), String.raw`\documentclass[language=greek, fontsize=12pt]{.labforge}
\labforgesetup{block-snap=line}
\makeatletter
\newcommand\markline[1]{\leavevmode\pdfsavepos\write-1{LF-Y #1 \the\c@page\space\the\pdflastypos}}
\makeatother
\begin{document}
\typeout{LF-LINE \the\baselineskip}
\markline{before}Κείμενο πριν.

\mytable[caption=Natural.]{natural.tex}

\mytable[caption=Weighted.]{weighted.tex}

\markline{after}Κείμενο μετά.

\mytable[caption=Long.]{long.tex}

\markline{end}Τέλος.

\mytable{bad.tex}
\end{document}
`);
  const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 240_000 });
  const log = readFileSync(join(folder, "main.log"), "utf8");
  assert.equal(run.status, 0, problems(log).join("\n"));
  // The only warning is the width that is not a number, set as 1.
  assert.deepEqual(problems(log).filter(line => !/Table column width/.test(line)), [], "no overfull lines or other warnings");
  assert.match(log.replace(/\n\(labforge\)\s*/g, " "), /Table column width "x" is not a positive number/);
  const line = Number(/LF-LINE ([\d.]+)pt/.exec(log)[1]) * 65536;
  const marks = Object.fromEntries([...log.matchAll(/LF-Y (\w+) (\d+) (\d+)/g)].map(m => [m[1], { page: Number(m[2]), y: Number(m[3]) }]));
  assert.equal(marks.before.page, marks.after.page, "the two tables fit on the first page");
  const lines = (marks.before.y - marks.after.y) / line;
  assert.ok(Math.abs(lines - Math.round(lines)) < 0.01, `text after the weighted table is ${lines} lines below, not a whole number`);
  if (!spawnSync("pdftotext", ["-v"]).error) {
    const text = spawnSync("pdftotext", ["-raw", join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout.replace(/\s+/g, " ");
    assert.ok(text.split("Sample Mass Note").length > 2, "the long weighted table repeats its header on the next page");
  }
});

test("the table of contents lists every heading with the page it is on, in the report's language and capitals", { timeout: 600_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const sentence = "The absorbance of the solution follows the law over the range, and the slope gives the absorptivity of the salt. ";
  // Texts of different lengths put some headings at the very end and the very start of a page.
  const sections = Array.from({ length: 24 }, (_, index) => `\\mysection{Part${index}x}\n${sentence.repeat(5 + index % 7)}\n\\mysubsection{Inner${index}x}\n${sentence.repeat(4 + index % 5)}`).join("\n");
  for (const { language, setup = "", options = "", columns, first = "Opening", heading, has = [], lacks = [] } of [
    { language: "english", heading: "Table of Contents", has: [/I\. Opening/, /References/, /Appendix A\. Rawdata/, /A\.I\. Deep/] },
    { language: "english", columns: true, options: "[depth=1]", heading: "Table of Contents", has: [/References/], lacks: [/Inner0x/] },
    { language: "greek", setup: "section-numbers=false", first: "OPENING", heading: "ΠΙΝΑΚΑΣ ΠΕΡΙΕΧΟΜΕΝΩΝ", has: [/Βιβλιογραφία/], lacks: [/I\. OPENING/] },
  ]) {
    const folder = temporaryFolder("labforge-contents-");
    cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
    writeFileSync(join(folder, "references.bib"), "@book{z, author={Zed, Zoe}, title={Last}, year={2020}}\n");
    writeFileSync(join(folder, "main.tex"), String.raw`\documentclass[bibliography, language=${language}, paper-size=150mm x 120mm]{.labforge}
\labforgesetup{margin=12mm, line-spread=1.1${setup ? `, ${setup}` : ""}}
\begin{document}
\mytableofcontents${options}
\newpage
${columns ? "\\begin{multicols}{2}" : ""}
\mysection{${first}}
\cite{z}
${sections}
\mybibliography
\myappendix{Rawdata}
\mysubsection{Deep}
Text.
${columns ? "\\end{multicols}" : ""}
\end{document}
`);
    const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 180_000 });
    assert.equal(run.status, 0, run.stdout.slice(-1500));
    assert.deepEqual(problems(readFileSync(join(folder, "main.log"), "utf8")), []);
    const pages = spawnSync("pdftotext", ["-layout", join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout.split("\f");
    const start = pages.findIndex(page => page.includes(first) && !page.includes(" . . "));
    const list = pages.slice(0, start).join("\n").replace(/[ \t]+/g, " ");
    assert.ok(list.includes(heading), `${heading} in ${list.slice(0, 200)}`);
    assert.doesNotMatch(list, new RegExp(`${heading} \\.`), "the list leaves itself out");
    for (const pattern of has) assert.match(list, pattern);
    for (const pattern of lacks) assert.doesNotMatch(list, pattern);
    for (const name of [first, ...Array.from({ length: 24 }, (_, index) => [`Part${index}x`, ...(options ? [] : [`Inner${index}x`])]).flat(), "Rawdata"]) {
      const listed = Number(new RegExp(`${name}[ .]+(\\d+)`).exec(list)?.[1]);
      assert.equal(listed, pages.findIndex((page, index) => index >= start && page.includes(name)) + 1, `${name} in the ${language} list`);
    }
  }
});

test("caption-width sets how wide one caption is, and is ignored beside text", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const folder = temporaryFolder("labforge-caption-width-");
  cpSync("tests/tex", folder, { recursive: true });
  cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
  const words = Array.from({ length: 40 }, () => "measure").join(" ");
  writeFileSync(join(folder, "main.tex"), String.raw`\documentclass[language=english]{.labforge}
\begin{document}
\myfigure[place=wrap, width=0.3, caption-width=0.8, caption=Beside.]{example-image-c.png}
Text beside the figure.

\myfigure[width=0.3, caption={alpha ${words}}]{example-image-a.png}
\myfigure[width=0.3, caption-width=0.8, caption={bravo ${words}}]{example-image-b.png}
\mytable[caption-width=5cm, caption={charlie ${words}}]{constants.tex}
\the\textwidth
\end{document}
`);
  const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 240_000 });
  assert.equal(run.status, 0, run.stdout.slice(-1500));
  assert.match(readFileSync(join(folder, "main.log"), "utf8"), /caption-width is ignored/);
  const html = spawnSync("pdftotext", ["-bbox", join(folder, "main.pdf"), "-"], { encoding: "utf8" }).stdout;
  const boxes = [...html.matchAll(/xMin="([\d.]+)"[^>]*xMax="([\d.]+)"[^>]*>([^<]+)</g)].map(([, left, right, word]) => ({ left: Number(left), right: Number(right), word }));
  const line = Number(boxes.find(box => /^[\d.]+pt$/.test(box.word)).word.slice(0, -2)) * 72 / 72.27;
  const width = first => {
    const start = boxes.findIndex(box => box.word === first);
    const caption = boxes.slice(start - 2, start + 41);
    return Math.max(...caption.map(box => box.right)) - Math.min(...caption.map(box => box.left));
  };
  for (const [first, expected] of [["alpha", 0.5 * line], ["bravo", 0.8 * line], ["charlie", 5 / 2.54 * 72]]) assert.ok(Math.abs(width(first) - expected) < 3, `${first} is ${width(first)} wide, not ${expected}`);
});

// Words with their page and box, from pdftotext.
function words(pdf) {
  const html = spawnSync("pdftotext", ["-bbox", pdf, "-"], { encoding: "utf8" }).stdout;
  return html.split("<page ").slice(1).flatMap((page, index) =>
    [...page.matchAll(/xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]+)</g)]
      .map(([, left, top, right, bottom, word]) => ({ page: index + 1, left: Number(left), top: Number(top), right: Number(right), bottom: Number(bottom), word })));
}
// A document of its own beside the specimens' files, built to the end.
function buildText(text) {
  const folder = temporaryFolder("labforge-text-");
  cpSync("tests/tex", folder, { recursive: true });
  cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
  writeFileSync(join(folder, "main.tex"), text);
  const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 240_000 });
  assert.equal(run.status, 0, run.stdout.slice(-1500));
  return { log: readFileSync(join(folder, "main.log"), "utf8"), words: words(join(folder, "main.pdf")) };
}
const counted = String.raw`\documentclass[language=english]{.labforge}
\newcount\wordcount \newcount\wordsleft
\newcommand{\words}[1]{\wordsleft=#1 \loop \global\advance\wordcount by 1 \advance\wordsleft by -1 w\the\wordcount\ the fraction was measured, \ifnum\wordsleft>0 \repeat}
`;
const textNumbers = found => found.filter(box => /^w\d+$/.test(box.word)).map(box => Number(box.word.slice(1)));

test("place=top and place=bottom put blocks at the ends of columns and the text runs on around them", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const all = words(build("column-blocks").pdf);
  const middle = 595 / 2;
  const column = (page, side) => all.filter(box => box.page === page && box.top < 780 && (box.left > middle) === (side === "right"));
  const numbers = textNumbers;
  const isText = box => /^(?:w\d+|fraction|measured,)$/.test(box.word);
  // Tables 1 and 2 stand at the foot of the first column of their page, their last row level with the text beside them.
  for (const [page, number] of [[1, "1.1:"], [2, "1.2:"]]) {
    const left = column(page, "left"), right = column(page, "right");
    const caption = left.find(box => box.word === number);
    assert.ok(caption, `Table ${number} is in the first column of page ${page}`);
    const above = left.filter(isText);
    assert.ok(Math.max(...above.map(box => box.bottom)) < caption.top, "no text under the table");
    assert.ok(caption.top - Math.max(...above.map(box => box.bottom)) < 25, "no gap above the table");
    const row = left.find(box => box.word === "96485"), last = Math.max(...right.filter(isText).map(box => box.bottom));
    assert.ok(Math.abs(row.bottom - last) < 8, `the last row ends at ${row.bottom}, the text at ${last}`);
    // The paragraph goes on at the top of the next column, with no word between.
    assert.equal(numbers(right)[0], numbers(left).at(-1) + 1);
  }
  // The lines of both columns are level.
  const lines = side => new Set(column(1, side).filter(box => /^w\d+$/.test(box.word)).map(box => box.top.toFixed(1)));
  const right = lines("right");
  assert.ok([...lines("left")].filter(top => right.has(top)).length > 20, "the columns share their lines");
  // The figure's caption comes before all text of its column, and every word is there once and in order.
  const caption = all.find((box, index) => box.word === "Figure" && all[index + 1].word === "1.1:");
  const side = column(caption.page, caption.left > middle ? "right" : "left");
  assert.ok(caption.top < Math.min(...side.filter(isText).map(box => box.top)), "the figure is at the top");
  assert.deepEqual([...numbers(all)].sort((a, b) => a - b), Array.from({ length: numbers(all).length }, (_, index) => index + 1));
});

test("blocks that wait for a column are all placed, once and in order", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const table = (name, place) => String.raw`\mytable[caption=Block${name}., label=${name}, place=${place}]{constants.tex}`;
  for (const columns of [2, 3]) {
    const { log, words: all } = buildText(`${counted}\\begin{document}
\\begin{multicols}{${columns}}
\\words{30}

\\mysection{Heading}
${["A", "B", "C", "D"].map((name, index) => table(name, index === 2 ? "top" : "bottom")).join("\n")}
\\words{90}

${table("E", "bottom")}
\\end{multicols}
\\words{3}
\\begin{multicols}{${columns}}
\\words{20}${table("F", "top")}
\\end{multicols}
\\end{document}
`);
    assert.deepEqual(problems(log), []);
    const blocks = all.filter(box => /^Block[A-F]\.$/.test(box.word));
    const order = blocks.map(box => ({ name: box.word[5], at: box.page * 1e6 + Math.floor(box.left / (595 / columns)) * 1e4 + box.top })).sort((a, b) => a.at - b.at);
    assert.equal(order.map(block => block.name).join(""), "ABCDEF", `${columns} columns`);
    assert.equal(textNumbers(all).length, 143);
    const heading = all.find(box => box.word === "Heading");
    assert.ok(all.some(box => /^w\d+$/.test(box.word) && box.page === heading.page && box.top > heading.bottom && box.top < heading.bottom + 30), "the heading keeps its text");
  }
});

test("in one column, top and bottom are the page's, and old or wrong places say so", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const { log, words: all } = buildText(String.raw`${counted}\begin{document}
\myreport[title=Titleword]
\mytable[caption=Upper., place=top]{constants.tex}
\words{40} \mytable[caption=Lower., place=float]{constants.tex} \words{160}

\myformula[place=top]{a = b}
\mytable[caption=Toolong., place=bottom]{yields.tex}
\mytable[caption=Longer., place=span-bottom]{yields.tex}
\words{3}
\end{document}
`);
  const found = word => all.find(box => box.word === word);
  const textOf = page => all.filter(box => box.page === page && box.word === "fraction");
  // The first table cannot go above the title, and the second keeps its place after it.
  assert.equal(found("Lower.").page, 2);
  assert.ok(found("Lower.").top > Math.max(...textOf(2).map(box => box.bottom)), "at the foot of the page");
  assert.equal(found("Titleword").page, 1);
  assert.equal(found("Upper.").page, 2, "no block above the title");
  assert.ok(found("Upper.").bottom < Math.min(...textOf(2).map(box => box.top)), "at the top of the page");
  assert.deepEqual(textNumbers(all), Array.from({ length: 203 }, (_, index) => index + 1));
  const flat = log.replace(/\n\(labforge\)\s*/g, " ");
  assert.match(flat, /place=float is now place=bottom/);
  assert.match(flat, /place=top works for figures, plots and tables/);
  assert.match(flat, /too tall for place=bottom/);
  assert.match(flat, /too tall for place=span-bottom/, "the warning names the place that was written");
  assert.equal(all.filter(box => box.word === "Toolong.").length, 1);
  assert.equal(all[all.findIndex(box => box.word === "Toolong.") - 1].word, "3:", "its number is not used twice");
});

test("a wrapped figure at the end of a page builds with no paragraph after it", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  const { log, words: all } = buildText(String.raw`${counted}\begin{document}
\words{4}

\vspace*{\dimexpr\textheight-6\baselineskip\relax}
\words{2}

\myfigure[place=wrap, width=0.3, caption=Beside.]{example-image-a.png}
\words{2}
\end{document}
`);
  assert.doesNotMatch(log, /^!/m);
  assert.equal(all.filter(box => box.word === "Beside.").length, 1);
});

test("blocks with the same place stack in one column, and tall ones leave no gap on the page before", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const table = (name, place) => String.raw`\mytable[caption=Block${name}., label=${name}, place=${place}]{constants.tex}`;
  const pair = place => `${table("A", place)}${table("B", place)}`;
  for (const place of ["top", "bottom"]) {
    for (const [open, close] of [[String.raw`\begin{multicols}{2}`, String.raw`\end{multicols}`], ["", ""]]) {
      const { log, words: all } = buildText(`${counted}\\begin{document}\n${open}\n\\words{20}${pair(place)} \\words{260}\n${close}\n\\end{document}\n`);
      assert.deepEqual(problems(log), []);
      const [a, b] = ["BlockA.", "BlockB."].map(word => all.find(box => box.word === word));
      assert.equal(a.page, b.page);
      assert.ok(Math.abs(a.left - b.left) < 1, "in the same column");
      assert.ok(b.top > a.top + 50, "the second under the first");
      const between = all.filter(box => box.page === a.page && box.word === "fraction" && box.top > a.top && box.top < b.top && (!open || (box.left > 297) === (a.left > 297)));
      assert.equal(between.length, 0, "no text between them");
    }
  }
  // Two figures that cannot share a column: the page they are asked for on stays full.
  const tall = name => String.raw`\myfigure[caption=Block${name}., label=${name}, place=bottom, width=0.9, height=13cm]{example-image-a.png}`;
  const { log, words: all } = buildText(`${counted}\\begin{document}\n\\begin{multicols}{2}\n\\words{85}${tall("A")}${tall("B")} \\words{200}\n\\end{multicols}\n\\end{document}\n`);
  assert.deepEqual(problems(log), []);
  const foot = (page, right) => Math.max(...all.filter(box => box.page === page && box.top < 755 && (box.left > 297) === right).map(box => box.bottom));
  for (const page of [1, 2]) assert.ok(Math.abs(foot(page, true) - foot(page, false)) < 8, `both columns of page ${page} are full`);
  assert.equal(all.filter(box => /^Block[AB]\.$/.test(box.word)).length, 2);
});

test("place=span-top and place=span-bottom put a block across all columns at the top or foot of a page", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const table = (name, place) => String.raw`\mytable[caption=Block${name}., label=${name}, place=${place}]{constants.tex}`;
  for (const columns of [2, 3]) {
    const { log, words: all } = buildText(`${counted}\\begin{document}
\\begin{multicols}{${columns}}
\\words{160}
${table("B", "span-top")}
${table("C", "span-top")}
\\words{200}
${table("D", "span-bottom")}
\\words{400}
\\myformula[place=span-bottom]{a = b}
\\end{multicols}
\\end{document}
`);
    const flat = log.replace(/\n\(labforge\)\s*/g, " ");
    assert.match(flat, /place=span-bottom works for figures, plots and tables/);
    assert.deepEqual(problems(log).filter(line => !/place=span-bottom works/.test(line)), []);
    const found = word => all.find(box => box.word === word);
    const pageOf = number => found(`w${number}`).page;
    const middle = 595 / 2;
    const textOn = page => all.filter(box => box.page === page && /^w\d+$/.test(box.word));
    const [b, c, d] = ["BlockB.", "BlockC.", "BlockD."].map(found);
    // The page of the block's mark, above the text of every column, the blocks one under the other.
    assert.equal(b.page, pageOf(160), `${columns} columns`);
    assert.equal(c.page, b.page);
    assert.ok(Math.abs(b.left - c.left) < 1 && c.top > b.top + 50, "stacked in the order written");
    const under = textOn(b.page);
    assert.ok(Math.min(...under.map(box => box.top)) > c.bottom, "the text starts under the blocks");
    assert.ok(under.some(box => box.left < middle) && under.some(box => box.left > middle), "the text is in the columns");
    // The table is as wide as the text, not one column.
    const value = all.find(box => box.page === b.page && box.word === "Value" && box.top > b.top && box.top < c.top);
    assert.ok(value.right > 500 && value.right - 72 > 2 * (middle - 72) * 0.9, `the table is across the columns, to ${value.right}`);
    // At the foot of its page, under the text of every column, on the page of its mark when the text still fits.
    assert.ok(d.page >= pageOf(360) && d.page <= pageOf(360) + 1);
    if (columns === 2) assert.equal(d.page, pageOf(360));
    const above = textOn(d.page);
    assert.ok(Math.max(...above.map(box => box.bottom)) < d.top, "the text ends over the block");
    assert.ok(above.some(box => box.left < middle) && above.some(box => box.left > middle), "the text is in the columns");
    assert.ok(d.top > 600, "at the foot of the page");
    // Every word is there once and in order.
    const numbers = textNumbers(all).sort((x, y) => x - y);
    assert.deepEqual(numbers, Array.from({ length: 760 }, (_, index) => index + 1));
  }
});

test("a span-top block is set in the document's colour, not in the colour of the text where its page breaks", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error || spawnSync("pdftoppm", ["-v"]).error) return t.skip("pdftotext and pdftoppm are not installed");
  const folder = temporaryFolder("labforge-colour-");
  cpSync("tests/tex", folder, { recursive: true });
  cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
  writeFileSync(join(folder, "main.tex"), `${counted}\\begin{document}
\\begin{multicols}{2}
\\words{300}\\textcolor{red}{\\words{150}\\mytable[caption=BlockA., place=span-top]{constants.tex}\\words{400}}\\words{100}
\\end{multicols}
\\end{document}
`);
  const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 240_000 });
  assert.equal(run.status, 0, run.stdout.slice(-1500));
  const all = words(join(folder, "main.pdf"));
  const block = all.find(box => box.word === "BlockA.");
  const textTop = Math.min(...all.filter(box => box.page === block.page && /^w\d+$/.test(box.word)).map(box => box.top));
  const red = number => number > 300 && number <= 850;
  assert.ok(textNumbers(all.filter(box => box.page === block.page)).some(red), "the red text runs across the page the table is on");
  // The page at 72 dpi, so a pixel is a point: no red above the text, where the table is.
  spawnSync("pdftoppm", ["-r", "72", "-f", String(block.page), "-l", String(block.page), "-singlefile", "main.pdf", "page"], { cwd: folder });
  const image = readFileSync(join(folder, "page.ppm"));
  const header = /^P6\s+(\d+)\s+(\d+)\s+\d+\s/.exec(image.toString("latin1", 0, 40));
  const [width, height, start] = [Number(header[1]), Number(header[2]), header[0].length];
  let redInk = 0, ink = 0;
  for (let y = 0; y < Math.min(height, Math.floor(textTop) - 2); y++) for (let x = 0; x < width; x++) {
    const at = start + 3 * (y * width + x), [r, g, b] = [image[at], image[at + 1], image[at + 2]];
    if (r > 150 && g < 100 && b < 100) redInk++; else if (r < 100 && g < 100 && b < 100) ink++;
  }
  assert.ok(ink > 500, "the table is drawn above the text");
  assert.equal(redInk, 0, "the table is not red");
});

test("a span-top or span-bottom block still waiting when the columns end goes to the top or foot of that page or the next, and in one column they are top and bottom", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const table = (name, place) => String.raw`\mytable[caption=Block${name}., label=${name}, place=${place}]{constants.tex}`;
  {
    const { log, words: all } = buildText(`${counted}\\begin{document}
\\begin{multicols}{2}
\\words{20}${table("A", "span-top")}${table("B", "span-bottom")}
\\end{multicols}
\\words{3}
\\end{document}
`);
    assert.deepEqual(problems(log), []);
    const found = word => all.find(box => box.word === word);
    assert.ok(found("BlockA.") && found("BlockB.") && found("w23"));
    assert.ok(found("BlockA.").bottom < found("w1").top, "at the top of the page");
    assert.ok(found("w21").top > found("w20").bottom, "the text after the columns follows them");
    assert.ok(found("BlockB.").top > 600 && found("BlockB.").page === 1, "at the foot of the page");
  }
  {
    // The last page of a longer text, after blocks at the ends of single columns, and columns closed by place=span.
    const { log, words: all } = buildText(`${counted}\\begin{document}
\\begin{multicols}{2}
\\words{60}${table("T", "top")}\\words{60}${table("U", "bottom")}\\words{30}${table("A", "span-bottom")}\\words{100}
${table("S", "span")}
\\words{60}${table("B", "span-bottom")}\\words{20}
\\end{multicols}
\\end{document}
`);
    assert.deepEqual(problems(log), []);
    const found = word => all.find(box => box.word === word);
    const numbered = page => all.filter(box => box.page === page && /^w\d+$/.test(box.word));
    for (const [name, mark] of [["A", 150], ["B", 310]]) {
      const block = found(`Block${name}.`);
      assert.ok(block.page - found(`w${mark}`).page <= 1 && block.page >= found(`w${mark}`).page, `${name} is on the page of its mark or the next`);
      assert.ok(block.top > 600 && block.top > Math.max(...numbered(block.page).map(box => box.bottom)), `${name} is at the foot of the page`);
    }
    assert.deepEqual(textNumbers(all).sort((x, y) => x - y), Array.from({ length: 330 }, (_, index) => index + 1));
  }
  {
    // Nothing goes above a title: the block is at the top of the next page, alone there.
    const { log, words: all } = buildText(`${counted}\\begin{document}
\\myreport[title=Titleword]
\\begin{multicols}{2}
\\words{40}${table("A", "span-top")}
\\end{multicols}
\\end{document}
`);
    assert.deepEqual(problems(log), []);
    const block = all.find(box => box.word === "BlockA.");
    assert.equal(block.page, 2);
    assert.ok(block.top < 120, "at the top, not in the middle");
  }
  const { log, words: all } = buildText(String.raw`${counted}\begin{document}
\myreport[title=Titleword]
${table("Upper", "span-top")}
\words{40} ${table("Lower", "span-bottom")} \words{160}
\end{document}
`);
  assert.deepEqual(problems(log), []);
  const found = word => all.find(box => box.word === word);
  const textOf = page => all.filter(box => box.page === page && box.word === "fraction");
  assert.equal(found("BlockLower.").page, 2);
  assert.ok(found("BlockLower.").top > Math.max(...textOf(2).map(box => box.bottom)), "at the foot of the page");
  assert.equal(found("Titleword").page, 1);
  assert.equal(found("BlockUpper.").page, 2, "no block above the title");
  assert.ok(found("BlockUpper.").bottom < Math.min(...textOf(2).map(box => box.top)), "at the top of the page");
  assert.deepEqual(textNumbers(all), Array.from({ length: 200 }, (_, index) => index + 1));
});

// A one-pixel image, for figures that only need to exist.
const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
function buildProject(files, body) {
  const engine = createRequire(import.meta.url)("../../build/engine/index.cjs");
  const folder = temporaryFolder("labforge-names-");
  cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
  cpSync("assets/templates/report/settings.tex", join(folder, ".settings.tex"));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(folder, path, ".."), { recursive: true });
    writeFileSync(join(folder, path), content === "pixel" ? pixel : content === "plot" ? readFileSync("tests/tex/plots/absorbance.tex") : content === "table" ? readFileSync("tests/tex/tables/yields.tex") : content);
  }
  writeFileSync(join(folder, "main.tex"), `\\documentclass{.labforge}\n\\begin{document}\n${body}\n\\end{document}\n`);
  const index = engine.writeFileIndex({ root: folder, archive: null, temporary: folder });
  const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 240_000 });
  return { status: run.status, index, log: readFileSync(join(folder, "main.log"), "utf8").replace(/\n\(labforge\)\s*/g, " "), aux: readFileSync(join(folder, "main.aux"), "utf8"), pdf: join(folder, "main.pdf") };
}

test("a bare file name finds a figure, plot or table in a subfolder through the generated index", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  const result = buildProject({ "graphics/sub/pic.png": "pixel", "plots/uv/absorbance.tex": "plot", "tables/x/yields.tex": "table", "graphics/my setup/side view.png": "pixel" },
    "\\myfigure[caption={Sub.}]{pic.png}\n\\myfigure[caption={Again.}, label=again]{sub/pic}\n\\myplot[caption={Curve.}]{absorbance}\n\\mytable[caption={Yields.}]{yields}\n\\myfigure[caption={Spaces.}]{side view.png}");
  assert.match(result.index, /\\lfindex\{graphics\}\{pic\.png\}\{sub\/pic\.png\}/);
  assert.match(result.index, /\\lfindex\{plots\}\{absorbance\}\{uv\/absorbance\}/);
  assert.match(result.index, /\\lfindex\{tables\}\{yields\}\{x\/yields\}/);
  assert.equal(result.status, 0, result.log.slice(-1500));
  assert.deepEqual(problems(result.log).filter(line => !/^Overfull/.test(line)), [], "a plot can come out a little wider than the line");
  for (const label of ["fig:pic", "plot:absorbance", "tab:yields"]) assert.match(result.aux, new RegExp(label), label);
  assert.ok(existsSync(result.pdf));
});

test("a bare name two subfolders share gives a warning and uses the first; a file in the folder itself wins", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  const result = buildProject({ "graphics/a/dup.png": "pixel", "graphics/b/dup.png": "pixel", "graphics/b/same.png": "pixel", "graphics/same.png": "pixel", "graphics/.hidden/ghost.png": "pixel" },
    "\\myfigure[caption={One.}]{dup.png}\n\\myfigure[caption={Two.}, label=two]{b/dup.png}\n\\myfigure[caption={Three.}]{same.png}");
  assert.equal(result.status, 0, result.log.slice(-1500));
  assert.match(result.log, /The name dup\.png matches several files in graphics\/: a\/dup\.png, b\/dup\.png\./);
  assert.equal((result.log.match(/matches several files/g) ?? []).length, 1, "one warning for the name");
  assert.doesNotMatch(result.index, /same\.png|ghost/);
  assert.deepEqual(problems(result.log).filter(line => !/matches several files/.test(line)), []);
});

test("the class declares the lab units that table smart formatting writes", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const { log, words: all } = buildText(String.raw`\documentclass[language=english]{.labforge}
\begin{document}
\unit{\milli\molar} \unit{\kilo\calorie\per\mole} \unit{\cfu\per\milli\litre} \unit{\enzymeunit\per\milli\gram}
\unit{\kilo\basepair} \qty{3000}{\rpm} \qty{5}{\ppm} \qty{2}{\ppb} \qty{30}{\psi} \qty{1.5}{\angstrom} $\psi$
\end{document}
`);
  assert.deepEqual(problems(log), []);
  const text = all.map(box => box.word).join(" ");
  for (const unit of ["mM", "kcal", "CFU", "U", "kbp", "rpm", "ppm", "ppb", "psi", "Å"]) assert.match(text, new RegExp(`(^|\\s|/)${unit}(\\s|/|$)`), unit);
});

test("a nomenclature lists each symbol beside its meaning, under its own heading, with the meanings lined up on the grid", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const { log, words: all } = buildText(String.raw`\documentclass[language=greek]{.labforge}
\begin{document}
\mysection{ΠΕΡΙΛΗΨΗ}
Κείμενο.
\begin{mynomenclature}
  \mysymbol{DP}{βαθμός πολυμερισμού}
  \mysymbol{FTFs}{φρουκτοζυλοτρανσφεράσες που μεταφέρουν μονάδες φρουκτόζης από τη σακχαρόζη σε έναν δέκτη, σε πολλές γραμμές του κειμένου}
  \mysymbol{\ce{GF_{$\nu$}}}{φρουκτάνη}
\end{mynomenclature}
\mysection{ΕΙΣΑΓΩΓΗ}
\begin{mynomenclature}[title=Symbols, width=3cm]
  \mysymbol{x}{one}
\end{mynomenclature}
\begin{mynomenclature}[title={}]
  \mysymbol{y}{two}
\end{mynomenclature}
\end{document}
`);
  assert.deepEqual(problems(log), []);
  const at = word => all.find(box => box.word === word);
  assert.ok(at("ΟΝΟΜΑΤΟΛΟΓΙΑ"), "the Greek heading, in the capitals of the section titles");
  assert.equal(all.filter(box => box.word === "ΟΝΟΜΑΤΟΛΟΓΙΑ").length, 1, "title= changes the heading and title={} leaves it out");
  assert.ok(at("Symbols"));
  assert.ok(!all.some(box => /^I+\.$/.test(box.word) && Math.abs(box.top - at("ΟΝΟΜΑΤΟΛΟΓΙΑ").top) < 2), "the heading has no number");
  const meanings = ["βαθμός", "φρουκτοζυλοτρανσφεράσες", "φρουκτάνη"].map(at);
  for (const meaning of meanings) assert.ok(Math.abs(meaning.left - meanings[0].left) < 0.5, "the meanings start together");
  assert.ok(meanings[0].left > Math.max(...["DP", "FTFs"].map(word => at(word).right)), "after the widest symbol");
  const wrapped = all.filter(box => box.top > meanings[1].top + 2 && box.top < meanings[2].top - 2);
  assert.ok(wrapped.length && wrapped.every(box => box.left >= meanings[0].left - 0.5), "a long meaning wraps under the meanings");
  const step = at("FTFs").top - at("DP").top;
  assert.ok(Math.abs((meanings[2].top - at("FTFs").top) / step - Math.round((meanings[2].top - at("FTFs").top) / step)) < 0.02, "the lines keep the grid");
  assert.ok(Math.abs(at("one").left - at("x").left - 3 * 72 / 2.54) < 1, "width= sets where the meanings start");
});

test("starred headings, formulas and reactions have no number; reaction rows are numbered and referenced one by one", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const { log, words: all } = buildText(String.raw`\documentclass[language=english]{.labforge}
\labforgesetup{number-depth=1}
\begin{document}
\mytableofcontents
\mysection*{Abstractx}
See \myref{rows}, \myref{rows[2]}, \myref{f} and \myref{one}.
\mysubsection*{Partx}
\mysection{Introx}
\mysubsection{Aimx}
\myformula[label=f]{a &= b \\ c &= d \nonumber \\ e &= f}
\myformula*{g &= h \\ i &= j}
\myreaction[label=one]{A + B -> C}
\myreaction[label=rows]{\ce{D &-> E} \\ \ce{E &-> F} \\ &\Delta H = 5 \nonumber}
\myreaction*{G -> H}
\myreaction*{\ce{K &-> L} \\ \ce{L &-> M}}
\myappendix*{Rawx}
\myformula{x = y \label{own}}
\end{document}
`);
  assert.deepEqual(problems(log).filter(line => /labforge/.test(line) && !/no starred form|in a row of/.test(line)), []);
  assert.match(log, /\\myappendix has no starred form, so the \* is\s+(\(labforge\)\s+)?ignored/);
  assert.match(log, /\\label in a row of \\myformula is ignored/);
  const text = all.map(box => box.word).join(" ");
  assert.match(text, /See Reactions R2 and R3, Reaction R3, Equations 1 and 2 and Reaction R1\./);
  assert.doesNotMatch(text, /Abstractx \.|Partx \./, "starred headings are not in the contents");
  assert.match(text, /I\. Introx/, "the first numbered section is I");
  assert.match(text, /I\.I\. Aimx/);
  const tags = all.filter(box => /^\((R?\d+)\)$/.test(box.word)).map(box => box.word);
  assert.deepEqual(tags, ["(1)", "(2)", "(R1)", "(R2)", "(R3)", "(3)"], "unnumbered rows and starred blocks carry no tag");
});

test("header-align sets the other headings on the first line, halfway or on the last line of a wrapped heading, and the rows keep the grid", { timeout: 300_000 }, t => {
  if (!installed) return t.skip("XeLaTeX and latexmk are not installed");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("pdftotext is not installed");
  const table = String.raw`\begin{labtable}{l[1.2] l l c}
\tablehead{Enzymex organism longer heading text & Mutationx & Sitex & Sourcex}
SacBx & Y429N & active & [1] \\
\end{labtable}`;
  const folder = temporaryFolder("labforge-header-");
  cpSync("assets/framework/labforge.cls", join(folder, ".labforge.cls"));
  mkdirSync(join(folder, "tables"));
  writeFileSync(join(folder, "tables", "wrap.tex"), table);
  writeFileSync(join(folder, "main.tex"), String.raw`\documentclass[language=english]{.labforge}
\labforgesetup{header-align=bottom}
\begin{document}
\mytable[label=a, caption={Setup.}]{wrap}
\mytable[label=b, caption={Top.}, header-align=top]{wrap}
\mytable[label=c, caption={Middle.}, header-align=middle]{wrap}
\end{document}
`);
  const run = spawnSync("latexmk", ["-xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], { cwd: folder, env, encoding: "utf8", timeout: 180_000 });
  assert.equal(run.status, 0, run.stdout.slice(-1500));
  assert.deepEqual(problems(readFileSync(join(folder, "main.log"), "utf8")), []);
  const found = words(join(folder, "main.pdf"));
  const tops = word => found.filter(box => box.word === word).map(box => box.top);
  const [enzyme, mutation, sacb] = ["Enzymex", "Mutationx", "SacBx"].map(tops);
  const line = sacb[0] - mutation[0];
  assert.equal(enzyme.length, 3);
  const offsets = mutation.map((top, index) => top - enzyme[index]);
  const heights = sacb.map((top, index) => top - enzyme[index]);
  assert.ok(heights.every(height => Math.abs(height - heights[0]) < 0.5), "every header is as many lines high, so the rows keep the grid");
  const step = heights[0] / 2;   // a two-line header, then one row
  assert.ok(Math.abs(offsets[0] - (line > 0 ? heights[0] - line : 0)) < 0.5, "bottom: on the last line");
  assert.ok(Math.abs(offsets[1]) < 0.5, "top: on the first line");
  assert.ok(Math.abs(offsets[2] - offsets[0] / 2) < 0.5, "middle: halfway");
  assert.ok(offsets[0] > step / 2, "the heading wraps");
});
