import fs from 'node:fs'; import path from 'node:path';
// Read-models for the Control Room screens — composed from existing Phase 1 state.
// No mutation happens here. Plain words only (labels come from labels.mjs at render time).
import { loadLeads, loadEvents } from '../store.mjs';
import { config } from '../config.mjs';
import { getState, currentLevel, isPaused } from '../state.mjs';
import { sendsToday, dailyAllowance, inSendWindow } from '../governor.mjs';
import { listPending } from '../agents/outbox.mjs';
import { listAlerts } from '../alert.mjs';
import { getHeartbeats } from '../watchdog.mjs';
import { assertSendable } from '../guard.mjs';

const REPLY_LABELS = { meeting: 'replyWantsCall', question: 'replyQuestion', pricing: 'replyPricing', interested: 'replyInterested', not_interested: 'replyNotNow', optout: 'replyStop', escalate_human: 'replySenior', ooo: 'replyOutOfOffice', other: 'replyOther', auto_reply: 'replyOutOfOffice' };
export const replyLabelKey = (cls) => REPLY_LABELS[cls] || 'replyOther';
export const REPLY_RANK = { escalate_human: 0, interested: 1, meeting: 2, pricing: 3, question: 4, other: 5, auto_reply: 6, ooo: 7, not_interested: 8, optout: 9 };

const localDayStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
export function fiveNumbers() {
  const events = loadEvents(); const leads = loadLeads(); const dayStart = localDayStart();
  const inDay = (e) => { const t = Date.parse(e.at || ''); return Number.isFinite(t) && t >= dayStart; };
  const sent = sendsToday(events);
  const allowance = dailyAllowance().allowance;
  const repliesToday = events.filter(e => inDay(e) && (e.kind === 'inbox.ingested' || e.kind === 'inbox.classified')).length;
  const undeliverableToday = events.filter(e => inDay(e) && /bounce|undeliver/i.test(e.kind || '')).length;
  const optoutsToday = events.filter(e => inDay(e) && /optout|stop/i.test(e.kind || '')).length;
  const leadsRepliedToday = leads.filter(l => (l.thread || []).some(m => m.direction === 'in' && Date.parse(m.at || 0) >= dayStart)).length;
  return { sent, allowance, replies: Math.max(repliesToday, leadsRepliedToday), undeliverable: undeliverableToday, optOuts: optoutsToday };
}

export function healthTicks() {
  const hb = getHeartbeats(); const now = Date.now();
  const age = (comp) => { const at = hb[comp]?.at ? (now - Date.parse(hb[comp].at)) / 60000 : Infinity; return Number.isFinite(age) ? Math.round(age) : null; };
  const poller = { ok: !!(hb.poller?.ok !== false && hb.poller?.at && (now - Date.parse(hb.poller.at)) <= 15 * 60000), ageMin: age('poller') };
  const agents = { ok: !!(hb.autopilot?.ok !== false && hb.autopilot?.at && (now - Date.parse(hb.autopilot.at)) <= 15 * 60000), ageMin: age('autopilot') };
  const worst = [poller.ageMin, agents.ageMin].filter(x => x !== null).sort((a, b) => a - b)[0];
  return { mailbox: poller, agents, lastCheckMin: worst === undefined ? null : worst };
}

// The NEEDS YOU list: OLDEST first, max 10 shown, everything actionable. Silence = all clear.
export function needsYou() {
  const leads = loadLeads(); const items = [];
  const unacked = listAlerts({ unackedOnly: true, limit: 20 });
  for (const a of unacked) {
    if (!['critical', 'high'].includes(a.severity)) continue;
    items.push({ at: a.at || a.ts || new Date().toISOString(), kind: 'safety', id: a.id, severity: a.severity, text: a.summary || 'Something needs you' });
  }
  for (const l of leads) {
    for (let i = 0; i < (l.thread || []).length; i++) {
      const m = l.thread[i];
      if (m.direction !== 'in' || m.handled) continue;
      if (l.last_reply_class === 'escalate_human') items.push({ at: m.at || new Date().toISOString(), kind: 'senior', id: `${l.id}:${i}`, severity: 'high', text: `Reply needs a senior person — ${l.company || 'a company'}` });
    }
  }
  const pending = listPending();
  if (pending.length) items.push({ at: pending.map(p => p.created_at).sort()[0] || new Date().toISOString(), kind: 'drafts', id: 'pending', severity: 'medium', text: `${pending.length} draft${pending.length === 1 ? '' : 's'} waiting for approval`, count: pending.length });
  items.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return items;
}

export function todayModel() {
  const st = getState(); const paused = isPaused(); const ny = needsYou();
  const hasCritical = ny.some(i => i.severity === 'critical');
  const health = healthTicks();
  const healthBad = !health.mailbox.ok || !health.agents.ok;
  const level = hasCritical || ny.some(i => i.severity === 'high') || healthBad ? 'red' : (ny.length ? 'amber' : (paused ? 'grey' : 'green'));
  return {
    status: level, paused, pauseReason: st.pause.reason, mode: config.dryRun ? 'practice' : 'live',
    level: currentLevel(), sendsOpen: inSendWindow(), numbers: fiveNumbers(), health,
    needsYou: ny.slice(0, 10), needsYouTotal: ny.length,
  };
}

export async function pendingDraftsModel() {
  const out = [];
  for (const d of listPending()) {
    const leads = loadLeads(); const lead = leads.find(l => l.id === (d.leadId || null) || (l.drafts || []).some(x => x.id === d.id));
    let verdict = { ok: null, problems: [] };
    if (lead) { const draft = lead.drafts.find(x => x.id === d.id); try { verdict = await assertSendable(draft, lead, { skipDomainCheck: true }); } catch (e) { verdict = { ok: false, problems: [String(e.message || e)] }; } }
    out.push({ ...d, verdict: { ...verdict, problems: (verdict.problems || []).map(p => plainProblem(p)) }, sourceFacts: lead ? (lead.dossier?.facts || []).slice(0, 8) : [] });
  }
  return out;
}
export function plainProblem(p) {
  const map = [
    [/suppress/i, 'This person or company asked not to be contacted — the email cannot go out.'],
    [/120 word/i, 'The email is longer than 120 words — cut it down.'],
    [/opt-?out|asked us to stop/i, 'The email is missing the line that tells people how to ask us to stop.'],
    [/address/i, 'The sender address line with the company’s physical address is missing.'],
    [/link/i, 'Too many links — one or two only.'],
    [/figure|number/i, 'A number in the email does not come from the company notes and is not marked as an estimate.'],
    [/guarantee|urgent|act now|limited time/i, 'Banned wording — no guarantees, no false urgency.'],
    [/subject/i, 'The subject line does not work — make it specific and honest.'],
    [/spf|dmarc|domain/i, 'The email address is not proven to be ours — sending stops.'],
  ];
  const s = String(p);
  for (const [rx, plain] of map) if (rx.test(s)) return plain;
  return 'A safety check failed: ' + s.slice(0, 140);
}

export function repliesModel() {
  const leads = loadLeads(); const items = [];
  for (const l of leads) {
    const t = l.thread || [];
    for (let i = 0; i < t.length; i++) {
      const m = t[i]; if (m.direction !== 'in') continue;
      items.push({ leadId: l.id, company: l.company, index: i, at: m.at, subject: m.subject || '', body: m.body || '', cls: l.last_reply_class || 'other', labelKey: replyLabelKey(l.last_reply_class || 'other'), handled: !!m.handled, rank: REPLY_RANK[l.last_reply_class || 'other'] ?? 5, from: l.contact_name || '' });
    }
  }
  items.sort((a, b) => (a.handled - b.handled) || (a.rank - b.rank) || Date.parse(a.at || 0) - Date.parse(b.at || 0));
  return items;
}

// ---------- Safety screen read-model (Phase 2) ----------
import { listSuppressions } from '../suppression.mjs';
import { readAuditTail } from '../audit.mjs';
import { getState as getGovernorState } from '../state.mjs';

const SLOW_DOWN_TEXT = {
  bounce_rate: 'too many emails could not be delivered',
  complaint: 'someone reported our emails',
  blocklist: 'our address was flagged by a mail provider',
  optout_breach: 'we contacted someone who had asked us to stop',
  risky_reply: 'a reply looked risky',
};
export function slowDownModel() {
  const d = getGovernorState();
  const rows = (d.demotions || []).map(x => ({ at: x.at, text: `Moved itself to a safer level because ${SLOW_DOWN_TEXT[x.reason] || 'one of its safety signals tripped'}.`, detail: x.detail || '' }));
  return { paused: d.pause.on === true, pauseReason: d.pause.reason || null, rows };
}
const BLOCKED_TEXT = { send_blocked: 'A send was stopped because it failed a safety check', rejected: 'A draft was rejected', do_not_contact_removed: 'An entry was removed from the do-not-contact list', demote: 'The system slowed itself down', pause: 'Sending was paused', alert_ack: 'An alert was acknowledged', draft_edited: 'A draft was edited' };
export function blockedActionsModel(limit = 8) {
  return readAuditTail(limit, { failedOnly: true }).map(r => ({ seq: r.seq, at: r.ts, text: BLOCKED_TEXT[r.action] || 'A safety check stopped something', detail: (r.failed || []).map(p => plainProblem(p)).join(' · ').slice(0, 300) || String(r.output || '').slice(0, 300) }));
}
export function identityModel() {
  let last = null; try { last = JSON.parse(fs.readFileSync(path.join(config.dataDir, 'identity-check.json'), 'utf8')); } catch {}
  return { address: config.senderEmail, last };
}
export function safetyModel() {
  const suppressions = listSuppressions().map(e => ({ id: e.id, scope: e.scope, value: e.value, reason: e.reason, at: e.added_at, note: e.note || '' })).sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  const unacked = listAlerts({ unackedOnly: true, limit: 5 }).map(a => ({ id: a.id, severity: a.severity, summary: a.summary, at: a.ts || a.at }));
  return { suppressions, unackedAlerts: unacked, slowDowns: slowDownModel(), blocked: blockedActionsModel(), identity: identityModel(), phoneAlerts: process.env.ALERT_WEBHOOK_URL ? 'on' : 'off' };
}
