// Watchdog — heartbeat every 15 minutes; failure alerts + pauses sending.
// Enforces: Rules §Audit/monitoring ("Heartbeat Every 15 minutes; failure raises an
// alert and pauses sending"), Playbook build-item 9.
import fs from 'node:fs'; import path from 'node:path';
import { config } from './config.mjs';
import { pauseSends } from './state.mjs';
import { alert } from './alert.mjs';
import { audit } from './audit.mjs';
const HEARTBEAT = () => path.join(config.dataDir, 'heartbeat.json');
export function touchHeartbeat(component, ok = true, note = '') {
  let hb = {}; try { hb = JSON.parse(fs.readFileSync(HEARTBEAT(), 'utf8')); } catch {}
  hb[component] = { at: new Date().toISOString(), ok, note: String(note).slice(0, 200) };
  const fp = HEARTBEAT(); const tmp = fp + '.tmp'; fs.mkdirSync(path.dirname(fp), { recursive: true }); fs.writeFileSync(tmp, JSON.stringify(hb, null, 2)); fs.renameSync(tmp, fp);
  return hb[component];
}
export function getHeartbeats() { try { return JSON.parse(fs.readFileSync(HEARTBEAT(), 'utf8')); } catch { return {}; } }
const REQUIRED = ['poller', 'autopilot'];
export function checkHeartbeats({ maxAgeMinutes = 15, now = new Date() } = {}) {
  const hb = getHeartbeats(); const failures = [];
  for (const comp of REQUIRED) {
    const beat = hb[comp];
    const ageMin = beat?.at ? (now - new Date(beat.at)) / 60000 : Infinity;
    if (!beat || beat.ok === false || ageMin > maxAgeMinutes) failures.push({ component: comp, ageMinutes: Number.isFinite(ageMin) ? Math.round(ageMin) : null, last: beat?.at || null, note: beat?.note || 'never seen' });
  }
  for (const f of failures) {
    alert({ severity: 'high', summary: `watchdog: ${f.component} silent for ${f.ageMinutes ?? '∞'} minutes — sends paused`, lines: [`${f.component} last heartbeat: ${f.last || 'never'}`, 'Sending is paused until the founder resumes with evidence (cli resume).', 'Decision needed: investigate + cli resume, or keep paused.'], source: 'watchdog' });
    pauseSends({ reason: `watchdog: ${f.component} heartbeat stale (>${maxAgeMinutes}m)` , by: 'watchdog' });
    audit({ agent: 'watchdog', action: 'heartbeat_failure', target: 'system', output: `${f.component} stale`, ruleChecks: { passed: [], failed: ['heartbeat-15min'] } });
  }
  return { ok: failures.length === 0, failures };
}
