import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { config, assertSafeSend } from '../config.mjs';
import { loadLeads, saveLeads, logEvent } from '../store.mjs';
import { assertSendable } from '../guard.mjs';
import { audit } from '../audit.mjs';
import { assertGovernorOk } from '../governor.mjs';
export function listPending() {
  const leads = loadLeads();
  const out = [];
  for (const lead of leads) for (const d of lead.drafts || []) if (d.status === 'pending_approval') out.push({ id: d.id, lead: lead.company, to: d.to, subject: d.subject, body: d.body, kind: d.kind, created_at: d.created_at, icp: lead.icp_score, verdict: lead.icp_verdict });
  return out;
}
export async function sendViaSmtp(draft, lead) {
  const nodemailer = await import('nodemailer').catch(() => null);
  if (!nodemailer) throw new Error('nodemailer not installed. Run: npm install nodemailer. (Draft kept unsent.)');
  const transport = nodemailer.default.createTransport({ host: config.smtp.host, port: config.smtp.port, secure: config.smtp.secure, auth: { user: config.smtp.user, pass: config.smtp.pass } });
  await transport.sendMail({ from: `"${config.senderName}" <${config.senderEmail}>`, to: draft.to, replyTo: config.replyTo, subject: draft.subject, text: draft.body });
}
export async function approveDraft(id, { execute = false, now = new Date() } = {}) {
  const leads = loadLeads();
  const lead = leads.find(l => (l.drafts || []).some(d => d.id === id));
  if (!lead) return { ok: false, error: `Draft ${id} not found` };
  const draft = lead.drafts.find(d => d.id === id);
  if (execute) {
    const gov = assertGovernorOk(now);
    if (!gov.ok) {
      audit({ agent: 'sender', action: 'send_blocked', target: lead.id, inputs: [{ ref: id, source: draft.kind }], output: gov.reason, ruleChecks: { passed: [], failed: ['governor'] }, approval: { status: 'blocked', approver: 'founder' } });
      return { ok: false, error: `Governor blocked the send: ${gov.reason}` };
    }
  }
  const gate = await assertSendable(draft, lead);
  if (!gate.ok) { audit({ agent: 'sender', action: 'send_blocked', target: lead.id, inputs: [{ ref: id, source: draft.kind }], output: 'compliance guard blocked', ruleChecks: { passed: [], failed: gate.problems }, approval: { status: 'blocked', approver: null } }); return { ok: false, error: 'Compliance guard blocked send', problems: gate.problems }; }
  if (execute) {
    const safe = assertSafeSend();
    if (!safe.ok) { // dry-run or missing creds: record as approved, not sent
      draft.status = 'approved_dryrun'; draft.decided_at = new Date().toISOString();
      audit({ agent: 'sender', action: 'approved_dryrun', target: lead.id, inputs: [{ ref: id, source: draft.kind }], output: safe.reason, ruleChecks: { passed: ['guard:assertSendable'], failed: [] }, approval: { status: 'approved_dryrun', approver: 'founder' } });
      logEvent({ kind: 'outbox.approve_dryrun', draft: id, reason: safe.reason });
      saveLeads(leads);
      return { ok: true, sent: false, note: safe.reason, draft };
    }
    await sendViaSmtp(draft, lead);
    draft.status = 'sent'; draft.sent_at = new Date().toISOString();
    audit({ agent: 'sender', action: 'sent', target: lead.id, inputs: [{ ref: id, source: draft.kind }], output: `to ${draft.to}`, ruleChecks: { passed: ['guard:assertSendable'], failed: [] }, approval: { status: 'executed', approver: 'founder' } });
    lead.stage = 'sent';
    lead.thread.push({ at: draft.sent_at, direction: 'out', subject: draft.subject, body: draft.body });
    logEvent({ kind: 'outbox.sent', draft: id, to: draft.to });
  } else {
    draft.status = 'approved'; draft.decided_at = new Date().toISOString();
    audit({ agent: 'sender', action: 'approved', target: lead.id, inputs: [{ ref: id, source: draft.kind }], output: 'awaiting execute', ruleChecks: { passed: ['guard:assertSendable'], failed: [] }, approval: { status: 'approved', approver: 'founder' } });
    logEvent({ kind: 'outbox.approved', draft: id });
  }
  saveLeads(leads);
  return { ok: true, sent: execute, draft };
}
export function rejectDraft(id, reason = 'not suitable') {
  const leads = loadLeads();
  const lead = leads.find(l => (l.drafts || []).some(d => d.id === id));
  if (!lead) return { ok: false, error: `Draft ${id} not found` };
  const draft = lead.drafts.find(d => d.id === id); draft.status = 'rejected'; draft.decided_at = new Date().toISOString(); draft.reason = reason;
  saveLeads(leads); logEvent({ kind: 'outbox.rejected', draft: id, reason });
  audit({ agent: 'sender', action: 'rejected', target: lead.id, inputs: [{ ref: id, source: draft.kind }], output: String(reason || ''), ruleChecks: { passed: [], failed: [] }, approval: { status: 'rejected', approver: 'founder' } });
  return { ok: true, draft };
}
