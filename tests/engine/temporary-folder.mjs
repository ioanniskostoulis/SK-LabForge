// Licensed under the GNU General Public License v2 or later. See LICENSE.
// The temporary folders of the engine tests. Each test file runs as its own process; its folders are removed when that process ends, passed or failed.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const folders = [];
process.on("exit", () => { for (const folder of folders) rmSync(folder, { recursive: true, force: true, maxRetries: 3 }); });

export function temporaryFolder(prefix) {
  const folder = mkdtempSync(join(tmpdir(), prefix));
  folders.push(folder);
  return folder;
}
