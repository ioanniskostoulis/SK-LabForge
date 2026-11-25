// Licensed under the GNU General Public License v2 or later. See LICENSE.
import type { ForgeAppProfile, ForgeEnvironment } from "forge-shell/app/profile";
import type { ForgeBlock } from "forge-shell/app/blocks";
import config from "../../forge.config.json";

// JSON gives plain strings; the environment and blocks are the shell's names, which check-app verifies in the file.
export const forgeApp = { ...config, environment: config.environment as ForgeEnvironment, blocks: config.blocks as ForgeBlock[] } satisfies ForgeAppProfile;
