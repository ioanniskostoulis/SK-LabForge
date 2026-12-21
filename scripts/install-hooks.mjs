// Licensed under the GNU General Public License v2 or later. See LICENSE.
// Delete the local Git hook an earlier version installed, which raised the version on every commit.
import { removeVersionHook } from "forge-shell/scripts/version-hook";

removeVersionHook({ marker: "# LabForge automatic patch version hook" });
