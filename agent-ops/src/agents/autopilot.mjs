import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.mjs';
import { loadLeads, saveLeads, logEvent, loadEvents } from '../store.mjs';
import { assertSendable } from '../guard.mjs';
import { ingestReplies } from './inbox.mjs';
import { draftAnswers } from './responder.mjs';
import { bumps } from './nurture.mjs';
import { researchLeads } from './research.mjs';
import { enrichLeads } from './enricher.mjs';
import { scoreLeads } from './scoring.mjs';
import { draftOutbound } from './copywriter.mjs';
import { importCsv } from './prospecting.mjs';
import { sendViaSmtp } from './outbox.mjs';
import { audit } from '../audit.mjs';
import { getState, isPaused } from '../state.mjs';

// Kill switch: env AUTOPILOT_KILL=1/true or the file agent-ops/.autopilot-kill.
// Checked before ANY send; pipeline steps still run (they are safe/offline).
const KILL_FILE = path.join(config.root, 'agent-ops', '.autopilot-kill');
// Cold outbound goes out only inside business hours in Lagos (WAT): Mon–Fri 07:30–17:30.
// The pipeline itself runs any time; only the send loop is suppressed outside the window.
export function inSendWindow(now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(now);
    const get = (t) => (parts.find(p => p.type === t) || {}).value;
    const wd = get('weekday'); const mins = Number(get('hour')) * 60 + Number(get('minute'));
    return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(wd) && mins >= 450 && mins <= 1050;
  } catch { return false; }
}
export function autopilotKilled() {
  const env = String(process.env.AUTOPILOT_KILL || '').toLowerCase();
  return env === '1' || env === 'true' || env === 'yes' || fs.existsSync(KILL_FILE);
}

// Count sends recorded today (local time) so the daily cap survives restarts.
export function sendsToday(events, now = new Date()) {
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const t = start.toISOString();
  return (events || []).filter(e => (e.kind === 'outbox.sent' || e.kind === 'autopilot.sent') && (e.at || '') >= t).length;
}

// Explicit, opt-in send gate. The per-draft human approval is replaced by:
// AUTOPILOT_SEND=true + DRY_RUN=false + SMTP creds + daily cap + kill switch.
export function assertAutopilotSend() {
  if (autopilotKilled()) return { ok: false, reason: 'killed — AUTOPILOT_KILL=1 or agent-ops/.autopilot-kill present; sending disabled (pipeline steps still ran)' };
  const st = getState();
  if (st.pause.on) return { ok: false, reason: `governor pause ON (${st.pause.reason || 'paused'}) since ${st.pause.since || 'unknown'} — founder must resume with evidence` };
  if (st.autonomy.level < 2) return { ok: false, reason: `autonomy state is Level ${st.autonomy.level}; autonomous send requires a recorded founder promotion to Level 2 (playbook ladder + entry conditions) — see 'agent-ops/src/cli.mjs state / promote'` };
  if (!config.autopilotSend) return { ok: false, reason: 'AUTOPILOT_SEND is not true — sending disabled (set AUTOPILOT_SEND=true in .env to enable autonomous send)' };
  if (config.dryRun) return { ok: false, reason: 'DRY_RUN=true — nothing is sent; set DRY_RUN=false when you are ready to send' };
  if (!config.smtp.host || !config.smtp.user || !config.smtp.pass) return { ok: false, reason: 'SMTP credentials missing (SMTP_HOST/SMTP_USER/SMTP_PASS)' };
  return { ok: true };
}

export async function autopilot({ csv, web = false, draftLimit = 10, cap, ignoreWindow = false } = {}) {
  const summary = { started_at: new Date().toISOString(), killed: autopilotKilled(), steps: {}, send: {} };

  // 1) Safe, local steps: read replies, draft answers, draft follow-ups.
  const ingest = await ingestReplies({ dir: config.inboxDir });
  summary.steps.repliesIngested = ingest.results;
  const answers = await draftAnswers({ limit: 20 });
  summary.steps.answersDrafted = Array.isArray(answers?.pending) ? answers.pending.length : 0;
  const bmp = bumps();
  summary.steps.bumpsDrafted = Array.isArray(bmp?.pending) ? bmp.pending.length : 0;

  // 2) Universe refresh (network only when asked): import, enrich, research, rescore, draft.
  if (csv) {
    const imp = await importCsv(csv);
    summary.steps.import = { added: imp.added, merged: imp.merged, total: imp.total };
  }
  if (web) {
    const en = await enrichLeads({ web: true });
    summary.steps.enrichedFound = (en?.results || []).filter(r => r.status === 'found').length;
    const rs = await researchLeads({ web: true });
    summary.steps.researched = Array.isArray(rs?.updated) ? rs.updated.length : 0;
  }
  summary.steps.scored = scoreLeads().leads.length;
  const drf = await draftOutbound({ limit: draftLimit });
  summary.steps.coldDraftsPending = Array.isArray(drf?.pending) ? drf.pending.length : 0;

  // 3) Send phase — capped, fully logged, kill-switched, business-hours only (WAT). Skipped drafts stay in outbox.
  const windowOk = ignoreWindow || inSendWindow();
  if (!windowOk && config.autopilotSend) {
    logEvent({ kind: 'autopilot.outside_hours', note: 'AUTOPILOT_SEND is true but it is outside Mon–Fri 07:30–17:30 WAT — sends suppressed; pipeline steps still ran. Use --force-window to override deliberately.' });
  }
  const capN = Number.isFinite(Number(cap)) ? Math.max(0, Number(cap)) : config.autopilotDailyCap;
  const gate = assertAutopilotSend();
  let sentToday = sendsToday(loadEvents());
  const leads = loadLeads();
  const candidates = [];
  for (const lead of leads) {
    for (const d of lead.drafts || []) {
      // approved_dryrun backlog is deliberately excluded — needs an explicit human --execute.
      if (d.status === 'pending_approval' || d.status === 'approved') candidates.push({ lead, draft: d });
    }
  }
  candidates.sort((a, b) => (b.lead.icp_score || 0) - (a.lead.icp_score || 0));

  const outcomes = [];
  for (const { lead, draft } of candidates) {
    if (sentToday >= capN) {
      logEvent({ kind: 'autopilot.cap_reached', cap: capN });
      outcomes.push({ id: draft.id, action: 'cap_reached', cap: capN });
      break;
    }
    const ok = assertSendable(draft, lead);
    if (!ok.ok) {
      logEvent({ kind: 'autopilot.ineligible', draft: draft.id, lead: lead.company, problems: ok.problems });
      outcomes.push({ id: draft.id, action: 'ineligible', problems: ok.problems });
      continue;
    }
    if (!windowOk) {
      outcomes.push({ id: draft.id, action: 'skipped_outside_window', reason: 'outside Mon–Fri 07:30–17:30 WAT send window' });
      continue;
    }
    if (!gate.ok) {
      outcomes.push({ id: draft.id, action: 'skipped', reason: gate.reason });
      continue;
    }
    try {
      await sendViaSmtp(draft, lead);
      draft.status = 'sent';
      draft.sent_at = new Date().toISOString();
      lead.stage = 'sent';
      lead.thread = lead.thread || [];
      lead.thread.push({ at: draft.sent_at, direction: 'out', subject: draft.subject, body: draft.body });
      sentToday += 1;
      logEvent({ kind: 'autopilot.sent', draft: draft.id, to: draft.to, lead: lead.company, subject: draft.subject });
      audit({ agent: 'sender', action: 'sent', target: lead.id, inputs: [{ ref: draft.id, source: draft.kind }], output: `to ${draft.to}`, ruleChecks: { passed: ['guard:assertSendable','governor:window','governor:cap','governor:kill'], failed: [] }, approval: { status: 'pre-approved_batch', approver: 'founder' }, autonomyLevel: 2 });
      outcomes.push({ id: draft.id, action: 'sent', to: draft.to });
    } catch (err) {
      logEvent({ kind: 'autopilot.send_failed', draft: draft.id, lead: lead.company, error: String(err?.message || err) });
      audit({ agent: 'sender', action: 'send_failed', target: lead.id, inputs: [{ ref: draft.id, source: draft.kind }], output: String(err?.message || err).slice(0,200), ruleChecks: { passed: [], failed: ['smtp'] }, approval: { status: 'pre-approved_batch', approver: 'founder' }, autonomyLevel: 2 });
      outcomes.push({ id: draft.id, action: 'failed', error: String(err?.message || err) });
    }
  }
  saveLeads(leads);
  if (!gate.ok) logEvent({ kind: 'autopilot.send_skipped', reason: gate.reason, candidates: candidates.length });
  summary.send = { gate: gate.ok ? 'enabled' : gate.reason, cap: capN, sentToday, candidates: candidates.length, window_ok: windowOk, outcomes };
  summary.finished_at = new Date().toISOString();
  logEvent({ kind: 'autopilot.run', killed: summary.killed, sentToday, cap: capN, candidates: candidates.length });
  return summary;
}
