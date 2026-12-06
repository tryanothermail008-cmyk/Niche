import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { config, assertSafeSend } from '../config.mjs';
import { loadLeads, saveLeads, logEvent } from '../store.mjs';
import { assertSendable } from '../guard.mjs';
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
export async function approveDraft(id, { execute = false } = {}) {
  const leads = loadLeads();
  const lead = leads.find(l => (l.drafts || []).some(d => d.id === id));
  if (!lead) return { ok: false, error: `Draft ${id} not found` };
  const draft = lead.drafts.find(d => d.id === id);
  const gate = assertSendable(draft, lead);
  if (!gate.ok) return { ok: false, error: 'Compliance guard blocked send', problems: gate.problems };
  if (execute) {
    const safe = assertSafeSend();
    if (!safe.ok) { // dry-run or missing creds: record as approved, not sent
      draft.status = 'approved_dryrun'; draft.decided_at = new Date().toISOString();
      logEvent({ kind: 'outbox.approve_dryrun', draft: id, reason: safe.reason });
      saveLeads(leads);
      return { ok: true, sent: false, note: safe.reason, draft };
    }
    await sendViaSmtp(draft, lead);
    draft.status = 'sent'; draft.sent_at = new Date().toISOString();
    lead.stage = 'sent';
    lead.thread.push({ at: draft.sent_at, direction: 'out', subject: draft.subject, body: draft.body });
    logEvent({ kind: 'outbox.sent', draft: id, to: draft.to });
  } else {
    draft.status = 'approved'; draft.decided_at = new Date().toISOString();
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
  return { ok: true, draft };
}
