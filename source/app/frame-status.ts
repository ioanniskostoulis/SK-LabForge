// Licensed under the GNU General Public License v2 or later. See LICENSE.
// LabForge's part of the status bar. Pure: it reads the report's build state and the message showing now.
import type { StatusBarState, StatusPlaces } from "forge-shell/app/status-bar";

/** The report's build state, the passing message (empty when none) and its kind, and the places of the view last used. */
export interface FrameStatusState {
  report: { building: boolean; buildProblem?: string | null } | null;
  message: string;
  kind: string;
  readouts: StatusPlaces;
}

/** The frame adds the document's name, the problems count and the line ending, so none of them is repeated here. */
export function frameStatus({ report, message, kind, readouts }: FrameStatusState): Partial<StatusBarState> {
  const building = report?.building ?? false;
  const problem = building ? "" : report?.buildProblem ?? "";
  return { stateLabel: building ? "Building" : "Ready", stateColor: kind === "error" || problem ? "var(--error)" : building ? "var(--accent-light)" : "var(--text3)",
    hint: message || problem || null, readouts };
}
