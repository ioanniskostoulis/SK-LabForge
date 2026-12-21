// Licensed under the GNU General Public License v2 or later. See LICENSE.
// Document › Insights: the counts of insights.ts in the shell's dialog, with its table.
import { openDialog } from "forge-shell/app/dialogs";
import { createTable } from "forge-shell/app/table";
import { countRows, insightsScope, type Insights, type TextCount } from "./insights";

export function showInsights(insights: Insights): Promise<unknown> {
  const columns: { key: string; name: string; tip: string; count: TextCount }[] = [
    { key: "text", name: "Text", tip: "Text: an estimate of what a reader sees, without commands, math, comments, references and table cells.", count: insights.text },
    ...(insights.selection ? [{ key: "selection", name: "Selection", tip: "Selection: the selected text as a reader sees it.", count: insights.selection }] : []),
    { key: "source", name: "Source", tip: "Source: everything typed in the files, with commands and comments.", count: insights.source },
  ];
  const table = createTable({
    label: "Insights", note: "Nothing to count.", visibleRows: countRows.length,
    columns: [{ key: "count", heading: "Count" }, ...columns.map((column) => ({ key: column.key, heading: column.name, numeric: true }))],
    rows: countRows.map(([label, key]) => ({ id: key, cells: {
      count: label,
      ...Object.fromEntries(columns.map((column) => [column.key, { text: String(column.count[key]), tip: column.tip }])),
    } })),
  });
  return openDialog({ title: "Insights", detail: insightsScope(insights), body: table.element, kind: "info", size: "medium" }).closed;
}
