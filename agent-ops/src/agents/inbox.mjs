import fs from 'node:fs'; import path from 'node:path';
import { config } from '../config.mjs'; import { loadLeads, saveLeads, logEvent } from '../store.mjs';
import { needsHuman } from '../guard.mjs'; import { complete } from '../llm.mjs';
import { recordOptout } from '../suppression.mjs';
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
