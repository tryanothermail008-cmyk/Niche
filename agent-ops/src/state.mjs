// Governor state — autonomy level, pause, demotions.
// Enforces: Rules §Process ("Only the founder can promote an autonomy level...
// Demotion is automatic and immediate when any trigger fires..."), prohibited 22
// (never weaken the governor), univers.#1 (kill switch / pause state before any
// action), Playbook §2 (ladder + automatic demotion rules).
// Founder actions (by string, evidence required) are recorded; agents have no
// promote/resume-without-founder path. Every demotion is immediate, one level,
// and flips pause ON until the founder explicitly resumes.
import fs from 'node:fs'; import path from 'node:path';
import { config } from './config.mjs';
import { logEvent } from './store.mjs';
import { audit } from './audit.mjs';
import { alert } from './alert.mjs';

const STATE_FILE = () => path.join(config.dataDir, 'state.json');
const FIRST_DEMOTION_REASONS = new Set(['bounce_rate', 'spam_complaint', 'blocklist', 'optedout_contact', 'wrong_or_risky_reply', 'poller_offline', 'manual']);

export function getState() {
  const fp = STATE_FILE();
  const base = { version: 1, autonomy: { level: 0, promoted_at: null, promoted_by: null, evidence: null, history: [{ level: 0, at: null, by: 'bootstrap', reason: 'Level 0 assisted by definition' }] }, pause: { on: false, reason: null, since: null, lifted_by: null, lifted_at: null }, demotions: [], rolling: [] };
  if (!fs.existsSync(fp)) return base;
  try { const d = JSON.parse(fs.readFileSync(fp, 'utf8')); return { ...base, ...d, autonomy: { ...base.autonomy, ...(d.autonomy || {}) }, pause: { ...base.pause, ...(d.pause || {}) } }; }
  catch { return base; }
}
function save(d) { const fp = STATE_FILE(); const tmp = fp + '.tmp'; fs.mkdirSync(path.dirname(fp), { recursive: true }); fs.writeFileSync(tmp, JSON.stringify(d, null, 2)); fs.renameSync(tmp, fp); }
const nowIso = () => new Date().toISOString();

export function currentLevel() { return getState().autonomy.level; }
export function isPaused() { return getState().pause.on === true; }

export function promote({ level, by, evidence } = {}) {
  if (!by || !String(by).trim()) throw new Error('promotion requires the founder’s name (by)');
  if (!evidence || !String(evidence).trim()) throw new Error('promotion requires recorded evidence (entry conditions in the playbook + logs)');
  const d = getState();
  const cur = d.autonomy.level;
  const target = Number(level);
  if (!Number.isInteger(target) || target < 1 || target > 3) throw new Error('level must be 1, 2 or 3 (Level 0 is the bootstrap default)');
  if (target !== cur + 1) throw new Error(`cannot jump from Level ${cur} to ${target}; the ladder moves one level at a time, with entry conditions and evidence per level`);
  d.autonomy = { level: target, promoted_at: nowIso(), promoted_by: String(by).slice(0, 80), evidence: String(evidence).slice(0, 500), history: [...d.autonomy.history, { level: target, at: nowIso(), by: String(by).slice(0, 80), reason: String(evidence).slice(0, 200) }] };
  save(d);
  logEvent({ kind: 'autonomy.promoted', level: target, by });
  audit({ agent: 'governor', action: 'promote', target: 'system', output: `level ${cur} → ${target}`, ruleChecks: { passed: ['founder-promotion', 'ladder-step', 'evidence-recorded'], failed: [] }, approval: { status: 'founder', approver: String(by).slice(0, 80) }, autonomyLevel: target, note: String(evidence).slice(0, 200) });
  return d.autonomy;
}
export function demote({ reason, detail = '', by = 'governor' } = {}) {
  if (!FIRST_DEMOTION_REASONS.has(reason)) throw new Error(`unknown demotion reason: ${reason}`);
  const d = getState(); const before = d.autonomy.level;
  if (before === 0) {
    if (!d.pause.on) { d.pause = { on: true, reason: `demotion-trigger at Level 0: ${reason}`, since: nowIso(), lifted_by: null, lifted_at: null }; save(d); }
    audit({ agent: 'governor', action: 'demote_trigger_at_level0', target: 'system', output: reason, ruleChecks: { passed: [], failed: [reason] }, autonomyLevel: 0, note: String(detail).slice(0, 200) });
    return { demoted: false, level: 0, paused: true, reason };
  }
  const after = before - 1;
  d.autonomy = { ...d.autonomy, level: after, promoted_at: null, promoted_by: null, evidence: null, history: [...d.autonomy.history, { level: after, at: nowIso(), by: `auto:${reason}`, reason: String(detail || reason).slice(0, 200) }] };
  d.pause = { on: true, reason: `auto-demotion (${reason}) — Level ${before} → ${after}`, since: nowIso(), lifted_by: null, lifted_at: null };
  d.demotions.push({ reason, detail: String(detail).slice(0, 300), from: before, to: after, at: nowIso() });
  save(d);
  logEvent({ kind: 'autonomy.demoted', reason, from: before, to: after });
  alert({ severity: 'high', summary: `governor auto-demotion: ${reason} — Level ${before} → ${after}, sends paused`, lines: [`Trigger: ${reason}. ${detail}`.trim(), 'Sending is PAUSED. Only the founder can resume (cli resume --by ... --evidence ...).', 'Decision needed: investigate, fix, then resume — or hold.'], source: 'governor' }).catch(() => {});
  audit({ agent: 'governor', action: 'demote', target: 'system', output: `level ${before} → ${after}; pause ON`, ruleChecks: { passed: [], failed: [reason] }, approval: { status: 'automatic', approver: null }, autonomyLevel: after, note: String(detail).slice(0, 200) });
  return { demoted: true, from: before, level: after, paused: true, reason };
}
export function pauseSends({ reason, by = 'governor' } = {}) {
  const d = getState();
  d.pause = { on: true, reason: String(reason || 'manual pause').slice(0, 200), since: nowIso(), lifted_by: null, lifted_at: null };
  save(d);
  logEvent({ kind: 'governor.paused', reason });
  audit({ agent: 'governor', action: 'pause', target: 'system', output: String(reason || 'manual').slice(0, 200), ruleChecks: { passed: [], failed: [] }, autonomyLevel: d.autonomy.level, note: `paused by ${by}` });
  return d.pause;
}
// Only the founder may lift a pause — never an agent, never the learner (Rules §Process).
export function resumeSends({ by, evidence } = {}) {
  if (!by || !String(by).trim()) throw new Error('resume requires the founder’s name');
  if (!evidence || !String(evidence).trim()) throw new Error('resume requires recorded evidence of the cleared condition');
  const d = getState();
  d.pause = { on: false, reason: null, since: null, lifted_by: String(by).slice(0, 80), lifted_at: nowIso(), last_evidence: String(evidence).slice(0, 300) };
  save(d);
  logEvent({ kind: 'governor.resumed', by });
  audit({ agent: 'governor', action: 'resume', target: 'system', output: 'pause lifted', ruleChecks: { passed: ['founder-resume', 'evidence-recorded'], failed: [] }, approval: { status: 'founder', approver: String(by).slice(0, 80) }, autonomyLevel: d.autonomy.level, note: String(evidence).slice(0, 200) });
  return d.pause;
}
// Rolling outcomes for the bounce trigger: counts sends/bounces over the last 50 sends.
export function recordOutcome({ kind } = {}) {
  if (!['send', 'hard_bounce', 'soft_bounce', 'complaint', 'optout_breach', 'risky_reply'].includes(kind)) throw new Error('bad outcome kind');
  const d = getState();
  d.rolling = [...(d.rolling || []), { kind, at: nowIso() }].slice(-100); // rolling 50-send basis; window must contain >=50 send events
  save(d);
  const sends = d.rolling.filter(r => r.kind === 'send').length;
  const bounces = d.rolling.filter(r => r.kind === 'hard_bounce').length;
  if (kind === 'complaint' || kind === 'optout_breach' || kind === 'risky_reply') demote({ reason: kind === 'complaint' ? 'spam_complaint' : kind === 'optout_breach' ? 'optedout_contact' : 'wrong_or_risky_reply', detail: `${kind} recorded at ${nowIso()}` });
  else if (sends >= 50 && bounces / Math.max(sends, 1) > 0.05) demote({ reason: 'bounce_rate', detail: `${bounces}/${sends} hard bounces over rolling 50 sends` });
  return { rolling: d.rolling.length };
}
