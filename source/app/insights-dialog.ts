// Licensed under the GNU General Public License v2 or later. See LICENSE.
// Document › Insights: the counts of insights.ts in the shell's dialog, with the table of its review dialogs.
import { openDialog } from "forge-shell/app/dialogs";
import { setTip } from "forge-shell/app/tips";
import { numberText } from "forge-shell/app/formats";
import { countRows, insightsScope, type Insights, type TextCount } from "./insights";

export function showInsights(insights: Insights): Promise<unknown> {
  // `to` is the shell's accented column: the text a reader sees is the count to hand in.
  const columns: { name: string; tip: string; className: string; count: TextCount }[] = [
    { name: "Text", tip: "An estimate of what a reader sees, without commands, math, comments, references and table cells.", className: "to", count: insights.text },
    ...(insights.selection ? [{ name: "Selection", tip: "The selected text as a reader sees it.", className: "from", count: insights.selection }] : []),
    { name: "Source", tip: "Everything typed in the files, with commands and comments.", className: "from", count: insights.source },
  ];
  const table = Object.assign(document.createElement("table"), { className: "changes" });
  const head = table.createTHead().insertRow();
  head.append(Object.assign(document.createElement("th"), { scope: "col", textContent: "Count" }));
  for (const column of columns) {
    const cell = Object.assign(document.createElement("th"), { scope: "col", textContent: column.name });
    setTip(cell, column.tip);
    head.append(cell);
  }
  const body = table.createTBody();
  for (const [label, key] of countRows) {
    const row = body.insertRow();
    row.append(Object.assign(document.createElement("td"), { className: "label", textContent: label }));
    for (const column of columns) row.append(Object.assign(document.createElement("td"), { className: column.className, textContent: numberText(column.count[key]) }));
  }
  return openDialog({ title: "Insights", detail: insightsScope(insights), body: table, kind: "info", size: "medium", className: "review" }).closed;
}
