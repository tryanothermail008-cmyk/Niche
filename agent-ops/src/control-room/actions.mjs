// Control Room buttons → the SAME guarded functions the CLI uses. Nothing here bypasses a
// guard: sending re-runs the governor and the content/suppression/auth checks inside
// approveDraft; pausing uses the shared pause state (which stops all sending paths).
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { config } from '../config.mjs';
import { loadLeads, saveLeads, logEvent } from '../store.mjs';
import { audit } from '../audit.mjs';
import { pauseSends, resumeSends, getState } from '../state.mjs';
import { approveDraft, rejectDraft } from '../agents/outbox.mjs';
import { draftAnswers } from '../agents/responder.mjs';
import { recordOptout } from '../suppression.mjs';
import { ackAlert } from '../alert.mjs';

const crAudit = (action, target, output, ruleChecks, approval) =>
  audit({ agent: 'control-room', action, target: target || 'system', output: String(output || '').slice(0, 400), ruleChecks: ruleChecks || { passed: [], failed: [] }, approval: approval || { status: 'founder', approver: 'founder' } });

export function pauseEverything(by, reason) {
  const name = String(by || '').trim(); if (!name) throw new Error('Refusing to pause without the founder’s name');
  const note = String(reason || 'founder pressed PAUSE EVERYTHING in the control room');
  const r = pauseSends({ reason: note, by: name });
  logEvent({ kind: 'controlroom.pause', by: name });
  crAudit('pause', 'system', note, { passed: ['founder-pause'], failed: [] }, { status: 'founder', approver: name });
  return r;
}
export function resumeSending(by, tickChecked, currentPauseReason) {
  if (tickChecked !== true) throw new Error('Refusing to resume: tick "I have checked why it paused" first');
  const name = String(by || '').trim(); if (!name) throw new Error('Resume requires the founder’s name');
  const reason = currentPauseReason ? `checked pause reason: ${currentPauseReason}` : 'checked why it paused';
  const r = resumeSends({ by: name, evidence: `Control room resume — founder ticked the check box; pause reason on screen: ${reason}`.slice(0, 300) });
  logEvent({ kind: 'controlroom.resume', by: name });
  return r;
}
export async function sendEmail(id, by) {
  const r = await approveDraft(id, { execute: true }); // governor + guard run inside
  logEvent({ kind: 'controlroom.send', draft: id, ok: r.ok });
  if (!r.ok) crAudit('send_refused', String(id), r.error || 'blocked', { passed: [], failed: ['governor-or-guard'] }, { status: 'blocked', approver: by || 'founder' });
  return r; // crAudit for execution is already written by approveDraft
}
export async function approveEmail(id) { const r = await approveDraft(id, { execute: false }); logEvent({ kind: 'controlroom.approve', draft: id, ok: r.ok }); return r; }
export function rejectEmail(id, reason, by) { const r = rejectDraft(id, reason || 'not suitable'); logEvent({ kind: 'controlroom.reject', draft: id, reason, ok: r.ok }); return r; }

export function editDraft(id, { subject, body }, by) {
  const leads = loadLeads();
  const lead = leads.find(l => (l.drafts || []).some(d => d.id === id));
  if (!lead) throw new Error('Draft not found');
  const draft = lead.drafts.find(d => d.id === id);
  if (draft.status !== 'pending_approval') throw new Error('Only drafts waiting for approval can be edited — nothing else may change');
  const s = String(subject ?? draft.subject).slice(0, 200), b = String(body ?? draft.body).slice(0, 8000);
  if (!s.trim() || !b.trim()) throw new Error('Subject and body cannot be empty');
  draft.subject = s; draft.body = b; draft.edited_at = new Date().toISOString(); draft.edited_by = String(by || 'founder').slice(0, 80);
  saveLeads(leads);
  logEvent({ kind: 'controlroom.draft_edited', draft: id, by: by || 'founder' });
  crAudit('draft_edited', lead.id, `draft ${id} edited; content re-checked at approval`, { passed: [], failed: [] }, { status: 'founder', approver: by || 'founder' });
  return { ok: true, draft: { id: draft.id, subject: draft.subject, body: draft.body } };
}

export async function draftAnswersNow(by) {
  const r = await draftAnswers({ limit: 10 });
  logEvent({ kind: 'controlroom.draft_answers', by: by || 'founder' });
  crAudit('draft_answers', 'pipeline', 'founder asked for suggested answers for new replies', { passed: [], failed: [] }, { status: 'founder', approver: by || 'founder' });
  return r;
}

export function markReplyDone(leadId, index, by) {
  const leads = loadLeads();
  const lead = leads.find(l => l.id === leadId);
  if (!lead) throw new Error('Company not found');
  const t = (lead.thread || [])[index];
  if (!t || t.direction !== 'in') throw new Error('Reply not found');
  t.handled = { at: new Date().toISOString(), by: String(by || 'founder').slice(0, 80) };
  saveLeads(leads);
  logEvent({ kind: 'controlroom.reply_done', lead: leadId, index, by: by || 'founder' });
  crAudit('reply_done', lead.id, `reply #${index} marked handled`, { passed: [], failed: [] }, { status: 'founder', approver: by || 'founder' });
  return { ok: true };
}

export function addToDoNotContact(leadId, by) {
  const leads = loadLeads();
  const lead = leads.find(l => l.id === leadId);
  if (!lead) throw new Error('Company not found');
  const r = recordOptout({ email: lead.contact_email, company: lead.company, domain: lead.domain, source: 'reply' }); // address + company (or domain) scope, instant
  lead.opted_out = true; lead.do_not_contact = true;
  for (const d of lead.drafts || []) if (d.status === 'pending_approval') d.status = 'cancelled_optout';
  saveLeads(leads);
  logEvent({ kind: 'controlroom.do_not_contact', lead: leadId, by: by || 'founder' });
  crAudit('do_not_contact', lead.id, 'person + company/domain added to do-not-contact list; pending drafts cancelled', { passed: ['suppression-recorded'], failed: [] }, { status: 'founder', approver: by || 'founder' });
  return { ok: true, added: r.length };
}

export function ackAlertNow(id, by) {
  const r = ackAlert(id);
  logEvent({ kind: 'controlroom.alert_ack', alert: id, by: by || 'founder' });
  crAudit('alert_ack', String(id), 'alert acknowledged from control room', { passed: [], failed: [] }, { status: 'founder', approver: by || 'founder' });
  return r;
}

// ---------- Safety screen actions (Phase 2) ----------
import { removeSuppression, addSuppression } from '../suppression.mjs';
import { assertDomainAuthenticated } from '../guard.mjs';

export function removeFromDoNotContact(id, evidenceNote, by) {
  const name = String(by || '').trim(); if (!name) throw new Error('Removal requires the founder');
  const note = String(evidenceNote || '').trim();
  if (note.length < 12) throw new Error('Removal needs the person’s written permission — quote it or say where it is (at least 12 characters)');
  let r; try { r = removeSuppression({ id, by: name, evidence: note }); }
  catch (e) { throw new Error('Removal refused: ' + String(e.message || e)); }
  if (!r.removed) throw new Error('Entry not found — nothing was removed');
  logEvent({ kind: 'controlroom.dnc_removed', id, by: name });
  crAudit('do_not_contact_removed', String(id), `removed with written permission: ${note.slice(0, 120)}`, { passed: ['founder-only', 'written-permission'], failed: [] }, { status: 'founder', approver: name });
  return r;
}

export function addDoNotContactEntry({ email, company, domain }, by) {
  const name = String(by || '').trim(); if (!name) throw new Error('Missing founder name');
  const e = String(email || '').trim().toLowerCase(), co = String(company || '').trim(), dom = String(domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (e && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new Error('That email address does not look right — check it and try again');
  if (!e && !co && !dom) throw new Error('Give an email address, a company, or a website domain');
  const added = [];
  if (e) added.push(addSuppression({ scope: 'address', value: e, reason: 'manual', source: 'control_room', note: 'added by founder from the control room' }));
  // A company named explicitly is its own company-wide block, shown as a separate entry.
  if (co) added.push(addSuppression({ scope: 'company', value: co, reason: 'manual', source: 'control_room', note: 'added by founder from the control room' }));
  if (dom) added.push(addSuppression({ scope: 'domain', value: dom, reason: 'manual', source: 'control_room', note: 'added by founder from the control room' }));
  logEvent({ kind: 'controlroom.dnc_added', email: e || null, company: co || null, domain: dom || null, by: name });
  crAudit('do_not_contact_added', e || co || dom, 'added from the control room', { passed: ['instant-effect'], failed: [] }, { status: 'founder', approver: name });
  return { ok: true, added: added.length };
}

export async function runIdentityCheck(by) {
  const name = String(by || '').trim() || 'founder';
  const result = await assertDomainAuthenticated(config.senderEmail, {}); // real check; placeholder domains fail fast without DNS
  const payload = { ok: !!result.ok, reason: result.reason || null, at: new Date().toISOString(), address: config.senderEmail };
  try { fs.writeFileSync(path.join(config.dataDir, 'identity-check.json'), JSON.stringify(payload, null, 2)); } catch {}
  logEvent({ kind: 'controlroom.identity_check', ok: payload.ok, by: name });
  crAudit('identity_check', config.senderEmail, payload.ok ? 'identity checks passed' : payload.reason, { passed: payload.ok ? ['spf', 'dmarc'] : [], failed: payload.ok ? [] : ['identity-checks'] }, { status: 'founder', approver: name });
  return payload;
}
