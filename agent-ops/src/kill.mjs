// Kill switch — single source of truth, used by the governor, both send gates and the dashboard.
// Env AUTOPILOT_KILL=1/true/yes or the file agent-ops/.autopilot-kill. Only the founder may
// create/remove these (filesystem + env convention, called out in cli help and README).
import fs from 'node:fs'; import path from 'node:path';
import { config } from './config.mjs';
export const KILL_FILE = () => path.join(config.root, 'agent-ops', '.autopilot-kill');
export function autopilotKilled() {
  const env = String(process.env.AUTOPILOT_KILL || '').toLowerCase();
  return env === '1' || env === 'true' || env === 'yes' || fs.existsSync(KILL_FILE());
}
