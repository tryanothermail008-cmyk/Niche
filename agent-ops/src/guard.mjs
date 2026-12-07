import { isSuppressed } from './suppression.mjs';
const BANNED = [/evade/i, /evasion/i, /hide (income|revenue|profit)/i, /off.?invoice/i, /tax.?free cash/i, /beat the (NRS|FIRS|taxman)/i, /fictitious/i, /fake (invoice|receipt|letter)/i, /back.?date/i, /bribe/i, /kickback/i];
const LEGAL_ESCALATE = [/penalty/i, /penalties/i, /sue/i, /lawyer/i, /police/i, /court/i, /fraud allegation/i, /guarantee/i, /ndpc breach/i, /data breach/i, /press/i, /journalist/i];
export function contentViolation(text) { return BANNED.find(rx => rx.test(text || '')) || null; }
export function needsHuman(text) { return LEGAL_ESCALATE.find(rx => rx.test(text || '')) || null; }
export function enforceUnsubscribe(lead) { return lead?.opted_out === true || lead?.do_not_contact === true; }
export function assertSendable(draft, lead) {
  const problems = [];
  if (enforceUnsubscribe(lead)) problems.push('lead is opted out / do-not-contact');
  const sup = isSuppressed({ email: draft?.to || lead?.contact_email, domain: lead?.domain, company: lead?.company });
  if (sup.suppressed) problems.push(`recipient suppressed (scope ${sup.entry.scope}, reason ${sup.entry.reason}) — Prohibited action 13`);
  const v = contentViolation(`${draft.subject} ${draft.body}`);
  if (v) problems.push(`banned phrase pattern: ${v}`);
  if (!draft.subject || draft.subject.length < 6) problems.push('subject too weak/short');
  if (!draft.to || !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(String(draft.to).trim())) problems.push('recipient address missing or invalid');
  if (!/unsubscribe|do not wish|reply “stop”|reply "stop"/i.test(draft.body)) problems.push('missing opt-out line');
  const linkCount = (String(draft.body).match(/https?:\/\//g) || []).length;
  if (linkCount > 2) problems.push('too many links (spam trigger)');
  return { ok: problems.length === 0, problems };
}
export function sanitiseFacts(text) { return String(text || '').replace(/[<>]/g, ''); }
