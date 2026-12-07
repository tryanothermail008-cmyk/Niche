import { isSuppressed } from './suppression.mjs';
import { config } from './config.mjs';
const config_shipsafeguard = () => String(process.env.COMPANY_ADDRESS || config.companyAddress || '').trim(); // read live so tests & late .env edits behave
const config_senderemail = () => String(process.env.SENDER_EMAIL || config.senderEmail);
const BANNED = [/evade/i, /evasion/i, /hide (income|revenue|profit)/i, /off.?invoice/i, /tax.?free cash/i, /beat the (NRS|FIRS|taxman)/i, /fictitious/i, /fake (invoice|receipt|letter)/i, /back.?date/i, /bribe/i, /kickback/i];
const OUTBOUND_BANNED = [/we guarantee/i, /guaranteed (outcome|result|recovery|recovered|refund|savings?|credits?)/i, /risk[- ]free/i, /act now/i, /last chance/i, /limited time/i, /offer expires/i, /don't miss out/i, /100% (recovery|recovered|success)/i, /promise (you|to) (recover|refund|get|deliver)/i, /guaranteed roi/i];
const LEGAL_ESCALATE = [/penalty/i, /penalties/i, /sue/i, /lawyer/i, /police/i, /court/i, /fraud allegation/i, /guarantee/i, /ndpc breach/i, /data breach/i, /press/i, /journalist/i];
const ALL_BANNED = [...BANNED, ...OUTBOUND_BANNED];
export function contentViolation(text) { return ALL_BANNED.find(rx => rx.test(text || '')) || null; }
export function needsHuman(text) { return LEGAL_ESCALATE.find(rx => rx.test(text || '')) || null; }
export function enforceUnsubscribe(lead) { return lead?.opted_out === true || lead?.do_not_contact === true; }
// Figures allowed only if traceable to the dossier/lead or explicitly labelled an estimate.
const FIGURE_RE = /(?:₦\s?[\d,]{4,}(?:\.\d+)?|\b\d{1,3}(?:,\d{3}){1,}\b|\b\d{2,}(?:\.\d+)?%)/g;
const ASSUMPTION_NEAR = /(estimate|estimated|assumption|assumed|roughly|approximately|approx\.?|indicative|planning figure|method|illustrative)/i;
export function unsourcedFigures(body, lead) {
  const b = String(body || '');
  const dossierNums = new Set();
  for (const f of (lead?.dossier?.facts || [])) for (const m of String(f).matchAll(/\d[\d,]*/g)) dossierNums.add(m[0].replace(/,/g, ''));
  const sentences = b.split(/(?<=[.!?\n])/);
  const flagged = [];
  for (const s of sentences) {
    const figs = s.match(FIGURE_RE) || [];
    if (!figs.length) continue;
    if (ASSUMPTION_NEAR.test(s)) continue;
    for (const fig of figs) {
      const digits = fig.replace(/[^\d.]/g, '').replace(/,/g, '');
      const seen = dossierNums.has(digits) || (digits.includes('%') && dossierNums.has(digits));
      if (!seen) flagged.push({ figure: fig.trim(), sentence: s.trim().slice(0, 120) });
    }
  }
  return flagged;
}
const words = (t) => String(t || '').trim().split(/\s+/).filter(Boolean).length;
export async function assertDomainAuthenticated(senderEmail, { resolveTxt } = {}) {
  const resolver = resolveTxt || (await import('node:dns/promises')).resolveTxt;
  const domain = String(senderEmail || '').split('@')[1] || '';
  if (!domain || /^(example\.com|example\.ng|test|invalid)$/i.test(domain)) return { ok: false, reason: `sending domain "${domain}" is a placeholder` };
  const txt = async (name) => { try { return (await resolver(name)).map(r => Array.isArray(r) ? r.join('') : String(r)); } catch { return null; } };
  const spf = await txt(domain);
  if (!spf || !spf.some(s => /v=spf1/i.test(s))) return { ok: false, reason: `SPF record missing for ${domain}` };
  const dmarc = await txt('_dmarc.' + domain);
  if (!dmarc || !dmarc.some(s => /v=DMARC1/i.test(s))) return { ok: false, reason: `DMARC record missing at _dmarc.${domain}` };
  const sel = process.env.DKIM_SELECTOR;
  if (sel) {
    const dkim = await txt(`${sel}._domainkey.${domain}`);
    if (!dkim || !dkim.some(s => /v=DKIM1/i.test(s))) return { ok: false, reason: `DKIM selector "${sel}" missing at ${sel}._domainkey.${domain}` };
  }
  return { ok: true };
}
export async function assertSendable(draft, lead, opts = {}) {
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
  if (draft.kind === 'cold' && words(draft.body) > 120) problems.push(`first touch runs to ${words(draft.body)} words (limit 120 — Rules: under 120 words)`);
  const figs = unsourcedFigures(draft.body, lead);
  for (const f of figs) problems.push(`unsourced figure "${f.figure}" (not in dossier and not labelled estimate — Rules: every number from dossier or labelled)`);
  if (!config_shipsafeguard()) problems.push('sender physical address not configured — set COMPANY_ADDRESS in .env (Rules: real name, title, company AND physical address)');
  else { const flat = (String(draft.body) || '').replace(/\s+/g, ' ').toLowerCase(); if (!flat.includes(config_shipsafeguard().replace(/\s+/g, ' ').toLowerCase())) problems.push('body does not contain the configured sender physical address'); }
  if (!opts.skipDomainCheck) { const auth = await assertDomainAuthenticated(config_senderemail(), { resolveTxt: opts.resolveTxt }); if (!auth.ok) problems.push(`sender domain not authenticated: ${auth.reason}`); }
  return { ok: problems.length === 0, problems };
}
export function sanitiseFacts(text) { return String(text || '').replace(/[<>]/g, ''); }
