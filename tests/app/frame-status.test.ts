// Licensed under the GNU General Public License v2 or later. See LICENSE.
import test from "node:test";
import assert from "node:assert/strict";
import { frameStatus } from "../../source/app/frame-status";

const idle = { report: { building: false }, message: "", kind: "info", readouts: { position: { line: 1, column: 1 } } };

test("the status bar leaves the report's name to the frame, so it shows once", () => {
  const status = frameStatus(idle);
  assert.equal(status.summary, undefined);
  assert.equal(status.detail, undefined);
  assert.deepEqual(status, { stateLabel: "Ready", stateColor: "var(--text3)", hint: null, readouts: { position: { line: 1, column: 1 } } });
});

test("a build, its problem and a passing message each show in the status bar", () => {
  const building = frameStatus({ ...idle, report: { building: true, buildProblem: "Old problem." } });
  assert.deepEqual([building.stateLabel, building.stateColor, building.hint], ["Building", "var(--accent-light)", null]);
  const failed = frameStatus({ ...idle, report: { building: false, buildProblem: "Build failed." } });
  assert.deepEqual([failed.stateColor, failed.hint], ["var(--error)", "Build failed."]);
  const message = frameStatus({ ...idle, report: null, message: "Could not save.", kind: "error" });
  assert.deepEqual([message.stateLabel, message.stateColor, message.hint], ["Ready", "var(--error)", "Could not save."]);
});
