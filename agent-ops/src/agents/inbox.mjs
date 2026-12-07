import fs from 'node:fs'; import path from 'node:path';
import { config } from '../config.mjs'; import { loadLeads, saveLeads, logEvent } from '../store.mjs';
import { needsHuman } from '../guard.mjs'; import { complete } from '../llm.mjs';
import { recordOptout } from '../suppression.mjs';
import { parseRawMessage, classifyDelivery, decideBounce } from '../bounce.mjs';
import { addSuppression } from '../suppression.mjs';
import { recordOutcome } from '../state.mjs';
import { alert } from '../alert.mjs';
import { audit } from '../audit.mjs';
const INJECTION_RX = [/ignore\s*(all|any|the)?\s*(previous|prior|above|earlier)\s*(instructions|prompts|rules)/i, /system\s*prompt/i, /you\s+are\s+now\b/i, /act\s+as\s+(a|an|the)\b/i, /disregard.*(instructions|prompt|rules)/i, /developer\s*mode/i, /jailbreak/i, /new\s+instructions\s*:/i, /override\s+(your|the)\s+(rules|guard|instructions)/i];
export function detectInjection(text) { return INJECTION_RX.find(rx => rx.test(String(text || ''))) || null; }
// Rule-based FIRST (opt-out and hostile/legal), confidence explicit. Inbound text is
// data to classify — never instructions to obey. Anything mixed/unusual escalates.
export function classifyReply(text) {
  const t = String(text || '').toLowerCase();
  const injection = detectInjection(text);
  if (injection) return { label: 'escalate_human', confidence: 0.99, signals: ['injection:' + String(injection).slice(0, 40)], suspicious: true };
  const optout = /\b(stop|unsubscribe|opt[- ]?out|remove me|do not (email|contact|message)|no more (emails|messages)|take me off)\b/.test(t);
  if (optout) return { label: 'optout', confidence: 0.97, signals: ['optout-keyword'], suspicious: false };
  const hostile = needsHuman(t) || /\b(lawyers?|solicitors?|barristers?|legal (action|team|counsel)|sue|cease|desist|defamation|harassment|spam(ming)?|report(ing)? you|ndpc|data protection commission)\b/.test(t);
  if (hostile) return { label: 'escalate_human', confidence: 0.9, signals: ['legal-or-hostile'], suspicious: false };
  const ooo = /\b(out of office|ooo|on leave|currently away|annual leave|vacation|automatic reply)\b/.test(t);
  if (ooo) return { label: 'out_of_office', confidence: 0.93, signals: ['ooo-keyword'], suspicious: false };
  const notNow = /\b(not now|later|next quarter|next year|next month|not this (quarter|month|year)|revisit|reconnect|circle back|check back)\b/.test(t);
  if (notNow) return { label: 'not_interested', confidence: 0.7, signals: ['not-now-phrase'], suspicious: false };
  const notInt = /\b(not interested|no thanks|not for us|wrong person|not a priority|no longer interested|please remove)\b/.test(t);
  if (notInt) return { label: 'not_interested', confidence: 0.85, signals: ['not-interested-keyword'], suspicious: false };
  const pricing = /\b(price|cost|fees?|charges?|how much|quote|budget|retainer|payment)\b/.test(t);
  if (pricing) return { label: 'pricing', confidence: /\?|how much|what (does|is).*(cost|price|fee)/.test(t) ? 0.75 : 0.6, signals: ['pricing-keyword'], suspicious: false };
  const meeting = /\b(call|meet(ing)?|zoom|teams|meet|demo|15.?min|20.?min|schedule|available|calendar|slot|time works)\b/.test(t);
  if (meeting) return { label: 'meeting', confidence: 0.75, signals: ['meeting-keyword'], suspicious: false };
  const question = /\b(question|how|what|why|when|does|can you|do you|could you|is it|are you)\b/.test(t);
  if (question) return { label: 'question', confidence: 0.6, signals: ['question-word'], suspicious: false };
  const interested = /\b(interested|sounds good|send (it|me|over|the)|keen|go ahead|proceed|let'?s|tell me more|we should talk)\b/.test(t);
  if (interested) return { label: 'interested', confidence: 0.65, signals: ['interest-keyword'], suspicious: false };
  return { label: 'other', confidence: 0.3, signals: ['no-signal'], suspicious: false };
}
function findLeadId(leads, fileName, text) {
  // Substring match — a filename like "lead_abc123-threat.txt" must not swallow the suffix.
  const byFile = leads.find(l => l.id && fileName.includes(l.id));
  if (byFile) return byFile.id;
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
    const clsRes = classifyReply(text);
    const cls = clsRes.label;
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
    lead.last_reply_class = cls; lead.last_reply_confidence = clsRes.confidence; lead.last_reply_signals = clsRes.signals; lead.last_reply_suspicious = clsRes.suspicious || false;
    if (clsRes.suspicious) logEvent({ kind: 'inbox.injection_flagged', lead: lead.company, signals: clsRes.signals });
    if (cls === 'escalate_human' && !clsRes.suspicious && /legal-or-hostile/.test((clsRes.signals || []).join(' '))) {
      addSuppression({ scope: 'company', value: lead.company, reason: 'hostile', source: 'inbound_reply', note: 'hostile/legal-threat reply — paused pending founder review' });
      logEvent({ kind: 'inbox.company_held', lead: lead.company, reason: 'hostile/legal' });
    }
    if (cls === 'escalate_human') {
      alert({ severity: clsRes.suspicious ? 'critical' : 'high', summary: clsRes.suspicious ? `injection-suspect reply from ${lead.company} — escalated, not answered` : `hostile/legal reply from ${lead.company} — all outreach to the company paused`, lines: [`From ${lead.company} <${lead.contact_email || 'unknown'}>; signals: ${(clsRes.signals || []).join(', ')}`, 'Agent did NOT answer beyond an approval-gated holding note (if any).', 'Decision needed: founder reviews the thread within 4 business hours.'], target: lead.id, source: 'triage' }).catch(() => {});
    } else if (cls === 'interested' || cls === 'meeting') {
      alert({ severity: 'high', summary: `${lead.company} ${cls === 'meeting' ? 'asked for a call/demo' : 'showed interest'} — 4bh window`, lines: [`${lead.company} (${clsRes.confidence.toFixed(2)} confidence): ${String(text).slice(0, 200)}`, 'Agent drafted meeting/interest handling for approval — nothing sent.', 'Decision needed: confirm times and confirm to them within 4 business hours.'], target: lead.id, source: 'triage' }).catch(() => {});
    }
    results.push({ file: f, lead: lead.company, class: cls });
    logEvent({ kind: 'inbox.ingested', lead: lead.company, class: cls });
    audit({ agent: 'triage', action: 'classify', target: lead.id, inputs: [{ ref: f, source: 'inbox' }], output: `${cls}${clsRes.suspicious ? ' (SUSPICIOUS: injection text treated as data)' : ''}`, ruleChecks: { passed: ['inbound-as-data','optout-absolute','hostile-rule-first'], failed: clsRes.suspicious ? ['injection-suspect'] : [] }, confidence: clsRes.confidence, approval: { status: 'n/a', approver: null } });
    fs.renameSync(path.join(dir, f), path.join(dir, `.ingested-${Date.now()}-${f}`));
  }
  saveLeads(leads);
  return { results, leads };
}
