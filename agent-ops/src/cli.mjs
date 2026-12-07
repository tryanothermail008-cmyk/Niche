#!/usr/bin/env node
import fs from 'node:fs'; import path from 'node:path';
import { ensureDirs, logEvent } from './store.mjs';
import { importCsv, discover } from './agents/prospecting.mjs';
import { researchLeads } from './agents/research.mjs';
import { enrichLeads } from './agents/enricher.mjs';
import { scoreLeads } from './agents/scoring.mjs';
import { draftOutbound } from './agents/copywriter.mjs';
import { listPending, approveDraft, rejectDraft } from './agents/outbox.mjs';
import { ingestReplies } from './agents/inbox.mjs';
import { draftAnswers } from './agents/responder.mjs';
import { bumps } from './agents/nurture.mjs';
import { buildReport } from './agents/report.mjs';
import { runPipeline } from './agents/orchestrator.mjs';
import { autopilot } from './agents/autopilot.mjs';
import { pollMailbox } from './agents/mailbox.mjs';
import { learn } from './agents/learn.mjs';
import { onboard } from './agents/onboard.mjs';
import { config } from './config.mjs';
import { listSuppressions, addSuppression, removeSuppression, seedFromLeads } from './suppression.mjs';
import { verifyAuditChain, auditSummary } from './audit.mjs';
import { getState, promote, demote, pauseSends, resumeSends } from './state.mjs';
import { listAlerts, ackAlert, repeatUnacked } from './alert.mjs';
import { checkHeartbeats, getHeartbeats, touchHeartbeat } from './watchdog.mjs';
import { runGolden } from './golden.mjs';
import { resetEnrollment } from './control-room/auth.mjs';
const args = process.argv.slice(2);
const cmd = args[0] || 'help';
const flag = (name) => { const i = args.findIndex(a => a === `--${name}`); if (i === -1) return undefined; const v = args[i + 1]; return (!v || v.startsWith('--')) ? true : v; };
const posArg = (idx) => args[1 + idx] && !args[1 + idx].startsWith('--') ? args[1 + idx] : undefined;
const json = (v) => console.log(JSON.stringify(v, null, 2));
ensureDirs();
if (cmd === 'help') {
  console.log(`agent-ops — Nigeria TaxOps outbound agents (human approval by default; autonomous capped send via 'autopilot' when explicitly enabled)

Commands:
  init                                   Create data/, inbox/, outbox/, logs/
  import <file.csv>                      Import Nigerian lead CSV
  enrich [--limit N] [--web]             Source published contact emails (site fetch; --web adds search)
  discover "<query>" [--web]             Create leads from search (needs BRAVE_API_KEY/SERPAPI_KEY + --web)
  score                                  Score ICP fit and tiering
  draft [--limit N]                      Draft cold emails (pending approval)
  pipeline <file.csv> [--web] [--drafts N]  import→research→score→draft
  autopilot [file.csv] [--web] [--drafts N] [--cap N]
                                         Unattended full pass: ingest replies → draft answers → bumps → rescore → draft.
                                         Sends only at autonomy Level 2+ (recorded promotion) AND AUTOPILOT_SEND=true
                                         AND DRY_RUN=false AND SMTP creds AND Mon–Fri 07:30–17:30 WAT AND governor cap
                                         (5/day ramping to 10/15 on clean results). Kill switch: AUTOPILOT_KILL=1 or touch agent-ops/.autopilot-kill
  outbox                                 List drafts awaiting approval
  approve <draftId> [--execute]          Approve; --execute sends via SMTP only if DRY_RUN=false & creds set, else keeps as approved-dry-run
  reject <draftId> --reason "..."        Reject a draft
  ingest-reply [--dir path]              Ingest reply files from inbox/ (from .eml/.txt dumps)
  poll [--limit N]                      ONE IMAP poll of unseen mail into the intake; DSNs route to bounce handling; updates heartbeat
  answer [--limit N]                     Draft answers to classified replies (pending approval)
  bumps                                  Draft day-3 / day-8 follow-ups (pending approval)
  report                                 Build pipeline report into logs/
  onboard <leadId|company> [--out file]  Write a client onboarding pack (engagement outline, NDPA/DPA, data checklist) into logs/
  learn [--apply|--revert]               Learning report from every logged operation; --apply writes data/learning.json (Responder FAQ boost); --revert deletes it
  dashboard                              Local ops console on 127.0.0.1:8787 (loopback only; serves lead PII — never deploy it)
  demo                                   Full dry-run on data/sample-leads.csv
  config                                 Print effective config (secrets redacted)
  suppression list                     List the suppression artifact (opt-outs are absolute)
  suppression add --email|--company|--domain X [--reason optout]
  suppression remove --id ID --by NAME --evidence 'written request text'
  suppression seed                      One-time migration: copy opted-out lead flags into the artifact
  audit-verify                       Verify hash chain + count blocked actions
  audit-summary                      Counts by action + chain check
  state                              Show autonomy level, pause state, promotion evidence, demotion history
  promote --level N --by "Name" --evidence "..."   Founder-only ladder promotion (one level at a time)
  demote --reason bounce_rate|spam_complaint|blocklist|optedout_contact|wrong_or_risky_reply|poller_offline|manual [--detail ...]
  pause --reason "..."          Founder pause of all sends/auto-replies
  resume --by "Name" --evidence "..."  Founder-only, evidence required
  alerts                             List alerts (unacked marked)
  alerts-ack <id>                   Acknowledge an alert (stops 2h/4h repeats)
  alerts-repeat                    Emit the due 2h and 4h repeats for unacked alerts
  watchdog                         One check of heartbeats; stale component → alert + pause sending
  heartbeat [component]            Touch a heartbeat manually (poller|autopilot|system)
  golden                             Run the golden set (50+ replies, 20 drafts); exits 1 on any regression
  control-room                       Start the private Control Room on http://127.0.0.1:8788 (loopback only, passkey login)
  control-room-auth-reset             Wipe the enrolled passkey (on this machine only) and allow first-visit re-enrolment
  alerts-test                        Fire one harmless test alert to your phone channel; reports delivered:'webhook' ONLY after a real HTTP 2xx, else log_only
`);
  process.exit(0);
}
if (cmd === 'init') { json({ ok: true, dataDir: config.dataDir, inbox: config.inboxDir, outbox: config.outboxDir }); }
else if (cmd === 'import') { const f = posArg(0); if (!f) throw new Error('csv path required'); const r = await importCsv(path.resolve(f)); json({ added: r.added, merged: r.merged, total: r.total }); }
else if (cmd === 'discover') { json(await discover(posArg(0) || 'Nigeria private hospitals e-invoice Lagos', { web: !!flag('web'), limit: Number(flag('limit') || 10) })); }
else if (cmd === 'enrich') { const r = await enrichLeads({ limit: Number(flag('limit') || 50), web: !!flag('web') }); json({ results: r.results.map(x => ({ company: x.company, status: x.status, email: x.email })) }); }
else if (cmd === 'research') { const r = await researchLeads({ web: !!flag('web'), limit: Number(flag('limit') || 25) }); json({ updated: r.updated.length }); }
else if (cmd === 'score') { json({ leads: scoreLeads().leads.map(l => ({ id: l.id, company: l.company, score: l.icp_score, verdict: l.icp_verdict })) }); }
else if (cmd === 'draft') { json(await draftOutbound({ limit: Number(flag('limit') || 20) })); }
else if (cmd === 'pipeline') { const r = await runPipeline({ csv: posArg(0) ? path.resolve(posArg(0)) : undefined, web: !!flag('web'), draftLimit: Number(flag('drafts') || 10) }); json({ csv: r.csv ? { added: r.csv.added, merged: r.csv.merged, total: r.csv.total } : null, researched: r.research?.updated?.length, scored: r.scoring?.leads?.length, drafted: r.drafts?.pending?.length, enrichedFound: (r.enrich?.results || []).filter(x => x.status === 'found').length, bumps: r.bumps?.pending }); }
else if (cmd === 'autopilot') { const r = await autopilot({ csv: posArg(0) ? path.resolve(posArg(0)) : undefined, web: !!flag('web'), draftLimit: Number(flag('drafts') || 10), cap: flag('cap') !== undefined ? Number(flag('cap')) : undefined, ignoreWindow: !!flag('force-window') }); json(r); }
else if (cmd === 'outbox') { json(listPending()); }
else if (cmd === 'approve') { json(await approveDraft(posArg(0), { execute: !!flag('execute') })); }
else if (cmd === 'reject') { json(rejectDraft(posArg(0), flag('reason') || 'not suitable')); }
else if (cmd === 'poll') { json(await pollMailbox({ limit: Number(flag('limit') || 25) })); }
else if (cmd === 'ingest-reply') { const r = await ingestReplies({ dir: flag('dir') || config.inboxDir }); json({ results: r.results }); }
else if (cmd === 'answer') { const r = await draftAnswers({ limit: Number(flag('limit') || 20) }); json({ pending: r.pending }); }
else if (cmd === 'bumps') { const r = bumps(); json({ pending: r.pending }); }
else if (cmd === 'report') { const r = buildReport(); console.log(r.markdown); console.error(`\nSaved: ${r.file}`); }
else if (cmd === 'onboard') { const r = onboard(posArg(0), { out: flag('out') }); json(r); }
else if (cmd === 'learn') { const r = learn({ apply: !!flag('apply'), revert: !!flag('revert') }); json({ report: r.report, applied: r.applied, reverted: r.reverted, summary: r.analysis ? { contacted: r.analysis.totals.contacted, replied: r.analysis.totals.replied, meetings: r.analysis.totals.meetings, proposals: r.analysis.proposals } : undefined }); }
else if (cmd === 'dashboard') { await import('./dashboard.mjs'); }
else if (cmd === 'demo') {
  const sample = path.resolve('agent-ops/data/sample-leads.csv');
  const imp = await importCsv(sample);
  const res = await researchLeads({ web: false });
  const sco = scoreLeads();
  const drf = await draftOutbound({ limit: 6 });
  const rep = buildReport();
  json({ import: { added: imp.added, merged: imp.merged, total: imp.total }, researched: res.updated.length, drafted: drf.pending, pendingApprovals: listPending(), report: rep.file });
}
else if (cmd === 'suppression') {
  const sub = args[1];
  if (sub === 'list') json(listSuppressions());
  else if (sub === 'add') json(addSuppression({ scope: flag('email') ? 'address' : flag('company') ? 'company' : 'domain', value: flag('email') || flag('company') || flag('domain'), reason: flag('reason') || 'manual', source: 'founder_cli', note: flag('note') || '' }));
  else if (sub === 'remove') json(removeSuppression({ id: flag('id'), by: flag('by'), evidence: flag('evidence') }));
  else if (sub === 'seed') json(seedFromLeads((await import('./store.mjs')).loadLeads()));
  else { console.error('suppression subcommand: list|add|remove|seed'); process.exit(2); }
} else if (cmd === 'alerts') json(listAlerts({}));
else if (cmd === 'alerts-ack') json(ackAlert(posArg(0)));
else if (cmd === 'alerts-repeat') json({ repeated: await repeatUnacked() });
else if (cmd === 'watchdog') json(checkHeartbeats({}));
else if (cmd === 'heartbeat') json(touchHeartbeat(posArg(0) || 'system', true, 'manual'));
else if (cmd === 'golden') { const r = await runGolden(); json(r); process.exit(r.failures.length ? 1 : 0); }
else if (cmd === 'state') json(getState());
else if (cmd === 'promote') json(promote({ level: Number(flag('level')), by: flag('by'), evidence: flag('evidence') }));
else if (cmd === 'demote') json(demote({ reason: flag('reason'), detail: flag('detail') || '', by: 'founder_cli' }));
else if (cmd === 'pause') json(pauseSends({ reason: flag('reason') || 'founder pause', by: 'founder' }));
else if (cmd === 'resume') json(resumeSends({ by: flag('by'), evidence: flag('evidence') }));
else if (cmd === 'audit-verify') json(verifyAuditChain());
else if (cmd === 'audit-summary') json(auditSummary());
else if (cmd === 'config') {
  const { llmApiKey, smtp, imap, braveKey, serpKey, ...rest } = config;
  json({ ...rest, llmApiKey: llmApiKey ? '***set***' : '', braveKey: braveKey ? '***set***' : '', serpKey: serpKey ? '***set***' : '', smtp: { ...smtp, pass: smtp.pass ? '***set***' : '' }, imap: { ...imap, pass: imap.pass ? '***set***' : '' } });
}
else if (cmd === 'control-room') { await import('./control-room/server.mjs'); }
else if (cmd === 'control-room-auth-reset') { const r = resetEnrollment(); logEvent({ kind: 'controlroom.auth_reset', by: 'founder_cli' }); json({ ...r, note: 'Passkey wiped on this machine. Next visit to the control room re-enrols a device. Nothing else was changed.' }); }
else if (cmd === 'alerts-test') {
  const { alert } = await import('./alert.mjs');
  const before = process.env.ALERT_WEBHOOK_URL ? 'webhook configured' : 'NO webhook configured (alerts are log_only — they are NOT reaching your phone)';
  const r = await alert({ severity: 'low', summary: 'TEST alert from TaxOps Control Room — harmless, you can ignore this', lines: ['This is a wiring test only. Nothing about real leads or clients is in it.', '', ''], source: 'control-room-test' });
  json({ channel_before: before, delivered: r.delivered, id: r.id, honest_note: r.delivered === 'webhook' ? 'Delivered to your bridge and accepted (HTTP 2xx). Check your phone.' : 'NOT delivered to your phone. Set ALERT_WEBHOOK_URL in agent-ops/.env and re-run — until then alerts stay in agent-ops/data/alerts.jsonl only.' });
}
else { console.error(`Unknown command: ${cmd}\nRun: node agent-ops/src/cli.mjs help`); process.exit(2); }
