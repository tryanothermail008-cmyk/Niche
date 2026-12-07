import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config.mjs';
import { loadLeads, saveLeads, logEvent } from '../store.mjs';
import { sanitiseFacts, needsHuman, enforceUnsubscribe } from '../guard.mjs';
import { complete } from '../llm.mjs';
import { isSuppressed } from '../suppression.mjs';
import { loadLearning } from './learn.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const readFaq = () => { try { return fs.readFileSync(path.join(HERE, '..', '..', 'knowledge', 'faq.md'), 'utf8'); } catch { return ''; } };
const tokens = (s) => String(s || '').toLowerCase().match(/[a-z]{4,}/g) || [];
const firstNameOf = (lead) => (lead.contact_name || '').trim().split(/\s+/)[0] || 'there';
function nextSlots(now = new Date()) {
  const wat = (d) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', weekday: 'short', day: 'numeric', month: 'short' }).format(d);
  const out = []; const d = new Date(now); d.setDate(d.getDate() + 1);
  const wanted = [{ wd: 2, h: 10, m: 0 }, { wd: 3, h: 14, m: 30 }, { wd: 4, h: 9, m: 30 }];
  for (let i = 0; i < 21 && out.length < 3; i++) {
    const w = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', weekday: 'short' }).format(d);
    const wd = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(w);
    const hit = wanted.find(x => x.wd === wd);
    if (hit) out.push(`${wat(d)} at ${String(hit.h).padStart(2,'0')}:${String(hit.m).padStart(2,'0')} WAT`);
    d.setDate(d.getDate() + 1);
  }
  return out;
}
function bestFaqSection(question) {
  const text = readFaq();
  const q = new Set(tokens(question));
  const learned = (loadLearning()?.faqBoost) || {};
  let best = { score: 0, title: '', body: '' };
  for (const m of text.matchAll(/## (.+?)\n([\s\S]*?)(?=\n## |$)/g)) {
    const sec = new Set(tokens(m[1] + ' ' + m[2]));
    let hit = 0; for (const t of q) if (sec.has(t)) hit++;
    hit += Number(learned[m[1].trim()] || 0); // learned outcome boost (learn --apply), max +3
    if (hit > best.score) best = { score: hit, title: m[1], body: m[2].trim() };
  }
  return best;
}
export async function draftAnswers({ limit = 20 } = {}) {
  const leads = loadLeads(); const pending = [];
  for (const lead of leads) {
    if (pending.length >= limit) break;
    if (enforceUnsubscribe(lead)) continue;
    if (isSuppressed({ email: lead.contact_email, domain: lead.domain, company: lead.company }).suppressed) continue;
    if (lead.auto_reply_until) { const until = Date.parse(lead.auto_reply_until); if (Number.isNaN(until) || Date.now() < until) continue; } // OOO — resume only when return date clearly passed
    const lastIn = [...(lead.thread || [])].reverse().find(m => m.direction === 'in');
    if (!lastIn) continue;
    if ((lead.drafts || []).some(d => d.kind === 'answer' && d.source_message_at === lastIn.at && d.status !== 'rejected')) continue;
    const cls = lead.last_reply_class || 'question';
    const conf = Number.isFinite(Number(lead.last_reply_confidence)) ? Number(lead.last_reply_confidence) : 1;
    if (cls === 'optout') continue;
    const escalate = !!needsHuman(lastIn.body) || cls === 'escalate_human' || conf < 0.6 || lead.last_reply_suspicious;
    const best = bestFaqSection(`${lastIn.body} ${cls}`);
    let body;
    if (cls === 'meeting') {
      const slots = nextSlots();
      body = `Hi ${firstNameOf(lead)} — happy to talk. I can do ${slots.join(', ')}. Which suits?\n\n${config.senderName} — ${config.companyName}`;
    } else if (escalate) {
      body = `Hi ${firstNameOf(lead)} — this one needs a specialist on our side. I'm looping in our senior consultant and they will come back within one working day with a written answer.\n\n${config.senderName} — ${config.companyName}`;
    } else if (cls === 'pricing') {
      body = `Hi ${firstNameOf(lead)} — straight answer: the diagnostic is ₦1.5m–₦5m, fixed scope (5–10 working days). Anything larger is quoted only after we see your rejection data. No obligation.\n\nWant to set up a 20-minute call to walk through it?\n\n${config.senderName} — ${config.companyName}`;
    } else {
      const fact = best.title ? `On “${sanitiseFacts(best.title)}”:\n${sanitiseFacts(best.body).split('\n').slice(0, 8).join('\n')}` : 'Here is the honest answer based on our standard scope.';
      body = `Hi ${firstNameOf(lead)},\n\n${fact}\n\nIf helpful, I can send the one-page exposure template so you can self-score rejections — just say so.\n\n${config.senderName} — ${config.companyName}`;
      if (config.llmProvider !== 'none' && config.llmApiKey) {
        try {
          const out = await complete({ system: 'Answer a Nigerian finance leader concisely and truthfully using ONLY the provided FAQ. No invented numbers. Never legal advice or guarantees. Soft next step. Max 140 words.', user: `FAQ:\n${best.body}\n\nTheir message:\n${lastIn.body}`, maxTokens: 320 });
          if (out && !needsHuman(out)) body = out.trim();
        } catch { /* keep template */ }
      }
    }
    const draft = { id: `ans_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, kind: 'answer', lead_id: lead.id, to: lead.contact_email || '', subject: `Re: ${'Nigeria TaxOps — ' + (best.title || 'your question')}`, body, status: 'pending_approval', source_message_at: lastIn.at, created_at: new Date().toISOString() };
    lead.drafts.push(draft); lead.stage = 'answer_drafted';
    pending.push({ id: draft.id, lead: lead.company, class: cls });
    logEvent({ kind: 'responder.drafted', lead: lead.company, class: cls });
  }
  saveLeads(leads);
  return { pending, leads };
}
