// Deliverability governor — the single send gate for ALL send paths.
// Enforces: Rules §Outbound (daily cap 5/day start → 10/15 after clean results;
// Mon–Fri 07:30–17:30 WAT; no Nigerian public holidays), univers.#1 (kill/pause),
// PRD §11 Gate 0; Playbook §7 (warm-up ramp); decision (d) 2026-12-06.
// Warm-up ramp is data-gated: stage 0 = 5/day; ≥20 lifetime sends with bounce<3%
// and zero complaints → 10/day; ≥50 sends same conditions → 15/day. Setting
// AUTOPILOT_DAILY_SEND_CAP in the environment applies a hard ceiling on top.
import fs from 'node:fs'; import path from 'node:path';
import { config } from './config.mjs';
import { getState } from './state.mjs';
import { autopilotKilled } from './kill.mjs';
import { audit } from './audit.mjs';

const WAT_FMT = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
// Fixed-date Nigerian public holidays (founder must confirm movable Islamic-calendar dates annually; omitted deliberately rather than guessed).
const PUBLIC_HOLIDAYS = new Set(['2026-01-01', '2026-05-01', '2026-06-12', '2026-10-01', '2026-12-25', '2026-12-26', '2027-01-01', '2027-05-01', '2027-06-12', '2027-10-01', '2027-12-25', '2027-12-26']);
export function watDateParts(now = new Date()) { const p = WAT_FMT.formatToParts(now); return Object.fromEntries(p.map(x => [x.type, x.value])); }
export function inSendWindow(now = new Date()) {
  const p = watDateParts(now);
  const mins = Number(p.hour) * 60 + Number(p.minute);
  const iso = now.toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
  if (PUBLIC_HOLIDAYS.has(iso)) return false;
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(p.weekday) && mins >= 450 && mins <= 1050;
}
export function isPublicHoliday(now = new Date()) { return PUBLIC_HOLIDAYS.has(now.toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' })); }
function readAuditActionCounts() {
  const fp = path.join(config.dataDir, 'audit.jsonl');
  const out = { sends: 0, hard_bounces: 0, complaints: 0, optout_breaches: 0, sent_today: 0 };
  if (!fs.existsSync(fp)) return out;
  const today = new Date(); const start = new Date(today); start.setHours(0, 0, 0, 0); const t0 = start.toISOString();
  for (const line of fs.readFileSync(fp, 'utf8').split('\n')) {
    if (!line) continue;
    let r; try { r = JSON.parse(line); } catch { continue; }
    if (r.action === 'sent') { out.sends++; if ((r.ts_utc || '') >= t0) out.sent_today++; }
    else if (r.action === 'hard_bounce') out.hard_bounces++;
    else if (r.action === 'complaint') out.complaints++;
    else if (r.action === 'optout_breach') out.optout_breaches++;
  }
  return out;
}
// The 5/10/15 clean-results ramp.
export function dailyAllowance() {
  const overrideEnv = process.env.AUTOPILOT_DAILY_SEND_CAP;
  const override = overrideEnv !== undefined ? Math.max(0, Number(overrideEnv) || 0) : null;
  const c = readAuditActionCounts();
  const bounceRate = c.sends > 0 ? c.hard_bounces / c.sends : 0;
  let ramp = 5;
  if (c.sends >= 50 && bounceRate < 0.03 && c.complaints === 0 && c.optout_breaches === 0) ramp = 15;
  else if (c.sends >= 20 && bounceRate < 0.03 && c.complaints === 0 && c.optout_breaches === 0) ramp = 10;
  return { allowance: override === null ? ramp : Math.min(ramp, override), ramp, sends: c.sends, bounce_rate: bounceRate, complaints: c.complaints, override };
}
export function sendsToday() { return readAuditActionCounts().sent_today; }
// One gate for every code path that can put mail on the wire.
export function assertGovernorOk(now = new Date()) {
  if (autopilotKilled()) return { ok: false, reason: 'killed — AUTOPILOT_KILL=1 or agent-ops/.autopilot-kill present' };
  const st = getState();
  if (st.pause.on) return { ok: false, reason: `governor pause ON (${st.pause.reason}) — founder resume with evidence required` };
  if (!inSendWindow(now)) return { ok: false, reason: `outside Mon–Fri 07:30–17:30 WAT send window${isPublicHoliday(now) ? ' (Nigerian public holiday)' : ''}` };
  const d = dailyAllowance(); const used = sendsToday();
  if (used >= d.allowance) return { ok: false, reason: `daily cap reached (${used}/${d.allowance}; ramp stage ${d.ramp}/day, override ${d.override ?? 'none'})` };
  return { ok: true, remaining: d.allowance - used, allowance: d.allowance };
}
