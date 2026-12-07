import fs from 'node:fs'; import path from 'node:path';
import { config } from '../config.mjs'; import { loadLeads, saveLeads, logEvent } from '../store.mjs';
import { needsHuman } from '../guard.mjs'; import { complete } from '../llm.mjs';
import { recordOptout } from '../suppression.mjs';
import { parseRawMessage, classifyDelivery, decideBounce } from '../bounce.mjs';
import { addSuppression } from '../suppression.mjs';
import { recordOutcome } from '../state.mjs';
import { audit } from '../audit.mjs';
export function classifyReply(text) {
  const t = (text || '').toLowerCase();
  if (/\b(stop|unsubscribe|opt[- ]?out|remove me|do not (email|contact)|no more emails)\b/.test(t)) return 'optout';
  if (/\b(not interested|no thanks|not for us|wrong person|not a priority)\b/.test(t)) return 'not_interested';
  if (/\b(out of office|ooo|on leave|currently away|vacation)\b/.test(t)) return 'out_of_office';
  if (needsHuman(text)) return 'escalate_human';
  if (/\b(price|cost|fee|how much|quote|budget|retainer|payment)\b/.test(t)) return 'pricing';
  if (/\b(call|meet|zoom|teams|demo|15.?min|schedule|available|calendar)\b/.test(t)) return 'meeting';
  if (/\b(question|how|what|why|when|does|can you|do you)\b/.test(t)) return 'question';
  if (/\b(interested|sounds good|send|let'?s|keen|go ahead|proceed)\b/.test(t)) return 'interested';
  return 'other';
}
function findLeadId(leads, fileName, text) {
  const m = fileName.match(/lead_[A-Za-z0-9_-]+/);
  if (m && leads.some(l => l.id === m[0])) return m[0];
  const emailMatch = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  if (emailMatch) { const l = leads.find(l => l.contact_email === emailMatch[0].toLowerCase() || l.domain === emailMatch[0].split('@')[1].toLowerCase()); if (l) return l.id; }
  return null;
}
export async function ingestReplies({ dir = config.inboxDir } = {}) {
  const leads = loadLeads(); const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => !f.startsWith('.') && /^[^.].+\.(txt|eml|md)$/i.test(f)) : [];
  const results = [];
  for (const f of files) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    // Deliverability artefacts first — never treated as replies.
    const dl = classifyDelivery(parseRawMessage(text));
    if (dl.kind === 'hard_bounce' || dl.kind === 'soft_bounce' || dl.kind === 'bounce_unknown') {
      const idGuess = (() => {
        if (dl.recipient) {
          const rec = dl.recipient.toLowerCase();
          const byEmail = leads.find(l => (l.contact_email || '').toLowerCase() === rec); if (byEmail) return byEmail.id;
          const dom = rec.split('@')[1]; if (dom) { const byDomain = leads.find(l => l.domain === dom); if (byDomain) return byDomain.id; }
        }
        return findLeadId(leads, f, text);
      })();
      const lead = idGuess ? leads.find(l => l.id === idGuess) : null;
      const dec = decideBounce(lead, dl);
      if (lead) {
        if (dec.action === 'suppress_permanent') {
          addSuppression({ scope: 'address', value: lead.contact_email, reason: dl.kind === 'hard_bounce' ? 'hard_bounce' : 'soft_bounce_limit', source: 'dsn', note: dl.diagnostic || '' });
          lead.email_status = dl.kind; lead.stage = 'bounced'; lead.opted_out = lead.opted_out || false;
          recordOutcome({ kind: 'hard_bounce' });
          results.push({ file: f, lead: lead.company, class: dl.kind, action: 'suppressed' });
          logEvent({ kind: 'inbox.bounced', lead: lead.company, kind: dl.kind });
        } else {
          lead.soft_bounces = Number(lead.soft_bounces || 0) + 1;
          recordOutcome({ kind: 'soft_bounce' });
          results.push({ file: f, lead: lead.company, class: dl.kind, action: 'retry_once', prior: lead.soft_bounces });
          logEvent({ kind: 'inbox.soft_bounce', lead: lead.company, count: lead.soft_bounces });
        }
        audit({ agent: 'triage', action: dl.kind, target: lead.id, inputs: [{ ref: f, source: 'dsn' }], output: dec.action, ruleChecks: { passed: ['bounce-handling'], failed: [] } });
      } else {
        results.push({ file: f, status: 'bounce_unmatched', dsn_recipient: dl.recipient || null });
      }
      fs.renameSync(path.join(dir, f), path.join(dir, `.bounced-${Date.now()}-${f}`));
      continue;
    }
    if (dl.kind === 'auto_reply') {
      const idGuess = findLeadId(leads, f, text);
      const lead = idGuess ? leads.find(l => l.id === idGuess) : null;
      if (lead) { lead.auto_reply_until = dl.returnDate ? new Date(dl.returnDate).toISOString() : null; lead.thread.push({ at: new Date().toISOString(), direction: 'in', subject: '(auto-reply)', body: text.slice(0, 2000) }); }
      if (lead) audit({ agent: 'triage', action: 'auto_reply', target: lead.id, inputs: [{ ref: f, source: 'dsn' }], output: dl.returnDate || 'out-of-office; cadence paused', ruleChecks: { passed: ['never-reply-to-autoreply'], failed: [] } });
      results.push({ file: f, lead: lead ? lead.company : null, class: 'auto_reply' });
      fs.renameSync(path.join(dir, f), path.join(dir, `.ingested-${Date.now()}-${f}`));
      continue;
    }
    const id = findLeadId(leads, f, text);
    if (!id) { results.push({ file: f, status: 'unmatched' }); continue; }
    const lead = leads.find(l => l.id === id);
    const cls = classifyReply(text);
    lead.thread.push({ at: new Date().toISOString(), direction: 'in', subject: '(reply)', body: text.slice(0, 4000) });
    lead.stage = cls === 'optout' ? 'opted_out' : 'replied';
    if (cls === 'optout') {
      lead.opted_out = true; lead.do_not_contact = true;
      recordOptout({ email: lead.contact_email, company: lead.company, domain: lead.domain, source: 'inbound_reply' });
      // One-line confirmation ONLY via the normal approval lane — never auto-sent.
      const cbody = `Hi ${(lead.contact_name || '').trim().split(/\s+/)[0] || 'there'} — noted, you will not hear from us again. Sorry for the noise.\n\n${config.senderName} — ${config.companyName}`;
      lead.drafts = lead.drafts || [];
      lead.drafts.push({ id: `optout_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, kind: 'optout_confirm', lead_id: lead.id, to: lead.contact_email || '', subject: 'Noted — you will not hear from us again', body: cbody, status: 'pending_approval', source_message_at: new Date().toISOString(), created_at: new Date().toISOString() });
      logEvent({ kind: 'inbox.optout_suppressed', lead: lead.company });
    }
    lead.last_reply_class = cls;
    results.push({ file: f, lead: lead.company, class: cls });
    logEvent({ kind: 'inbox.ingested', lead: lead.company, class: cls });
    audit({ agent: 'triage', action: 'classify', target: lead.id, inputs: [{ ref: f, source: 'inbox' }], output: cls, ruleChecks: { passed: ['inbound-as-data','optout-absolute'], failed: [] }, confidence: cls === 'other' ? 0.3 : 0.8, approval: { status: 'n/a', approver: null } });
    fs.renameSync(path.join(dir, f), path.join(dir, `.ingested-${Date.now()}-${f}`));
  }
  saveLeads(leads);
  return { results, leads };
}
