import { config } from '../config.mjs';
import { loadLeads, saveLeads, logEvent } from '../store.mjs';
import { complete } from '../llm.mjs';
import { contentViolation } from '../guard.mjs';
const firstName = (n) => (n || '').trim().split(/\s+/)[0] || '';
const PAIN_PHRASE = {
  tin_mismatch_rejections: 'invoice rejections on TIN mismatch',
  input_vat_unclaimed: 'unclaimed input VAT',
  hmo_claims_backlog: 'HMO claims backlog',
  fuel_cost_claims: 'fuel-cost claims',
  demurrage: 'demurrage and turnaround costs',
  e_invoice_rejections: 'e-invoicing rejections',
  wht_credit_lost: 'lost WHT credits',
  wht_credit_certificates: 'WHT credit certificates',
  vat_reclaim: 'VAT reclaims',
  quarterly_audits: 'the quarterly audit scramble',
  excluded_from_small_co_relief: 'exclusion from the small-company tax relief',
  payroll_reporting: 'payroll reporting',
  multi_branch: 'multi-branch invoice volume',
  not_vat_registered: 'VAT registration',
  unclear_records: 'unclear records',
  ndpa_scope: 'NDPA 2023 scope'
};
const painPhrases = (lead, max = 3) => (lead.pain_signals || []).slice(0, max).map(k => PAIN_PHRASE[k] || k).join(', ') || 'rejected e-invoices and unclaimed credits';
const fmtTurnover = (n) => { const v = Number(n) || 0; if (!v) return 'turnover undisclosed'; if (v >= 1e9) return `₦${(v / 1e9).toFixed(v % 1e9 === 0 ? 0 : 2)}bn`; return `₦${Math.round(v / 1e6).toLocaleString()}m`; };
const fmtNaira = (n) => `₦${Math.round(Number(n) || 0).toLocaleString()}`;
const SECTOR = { fmcg_distribution: 'FMCG/distribution', logistics: 'logistics/haulage', healthcare: 'healthcare', oil_gas_services: 'oil & gas services', hospitality: 'hospitality', manufacturing: 'manufacturing', professional_services: 'professional services', ict: 'technology', energy: 'energy', construction: 'construction/real estate', agriculture: 'agribusiness' };
// Deterministic A/B variant per lead (FNV-1a) — tagged on the draft so the
// learning loop can attribute replies to a subject style. Delete/ignore freely.
const variantFor = (lead) => { let h = 2166136261; for (const c of String((lead && lead.id) || '')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return (h & 1) === 0 ? 'A' : 'B'; };
const AVG_INVOICE = { fmcg_distribution: 180000, logistics: 950000, healthcare: 320000, oil_gas_services: 2400000, hospitality: 85000, manufacturing: 420000, professional_services: 380000, ict: 290000, agriculture: 150000, energy: 1500000, construction: 900000 };
const sig = () => `${config.senderName} — ${config.companyName}\n${config.companyTagline}\n${config.companyWebsite}`;
const optOut = 'If now isn\u2019t right, reply "stop" and I\u2019ll keep you off the list.';
function directClientBody(lead) {
  const avg = AVG_INVOICE[lead.sector] || 150000;
  const n = lead.invoice_volume_monthly || 0;
  const billed = n ? n * avg : 0;
  const greet = firstName(lead.contact_name) ? `Hi ${firstName(lead.contact_name)}` : 'Hi there';
  const turnover = lead.turnover_ngn ? ` · turnover ≈ ${fmtTurnover(lead.turnover_ngn)}` : '';
  const workload = billed ? `With roughly ${fmtNaira(billed * 12)} of invoiced work a year, even 5% loss to rejections or unclaimed credits is real money.` : 'With your invoice volume, even a small rejection rate or unclaimed credits quietly burns weeks of working capital.';
  return `${greet} — keeping this short.

I work with ${SECTOR[lead.sector] || 'Nigerian'} finance teams through the NRS e-invoicing transition. The pattern we keep seeing: ${painPhrases(lead)}. ${workload}${turnover ? `\n\n(You: ${SECTOR[lead.sector] || lead.sector}${turnover} · VAT registered${lead.location ? ` · ${lead.location}` : ''})` : ''}

What we do, plainly:
1) One-page audit (5–10 days) — quantify which invoices reject and why (TIN mismatch, fields, tariff), and which input VAT/WHT credits sit unclaimed.
2) 90-day fix — pre-validate before invoices hit NRS, clean the customer-TIN master, reconcile credits, hand over an audit pack.
3) Managed TaxOps — monitoring, resubmission, NRS correspondence. Lawful recovery only; we never touch aggressive structuring.

No deck. Want a 5-line note of what your rejections are costing you, or a 15-minute call? Just say so.

${optOut}

${sig()}`;
}
function partnerBody(lead) {
  const greet = firstName(lead.contact_name) ? `Hi ${firstName(lead.contact_name)}` : 'Hi there';
  return `${greet} — keeping this short.

We help Nigerian businesses stay inside the NRS e-invoicing net: pre-validation before invoices reach NRS, customer-TIN cleanup, VAT/WHT credit reconciliation, and the audit pack. You sit closer to the pain than we do — when your client hears "MBS", it's usually you they call first.

Two ways to work together:
1) You refer, we deliver — you keep the relationship and the sign-off; we agree a partner fee or success share that suits you.
2) White-label desk — we run the validation work quietly under your brand through the Jan–Mar 2027 medium-taxpayer window.

No obligation — a 15-minute call to test fit?

${optOut}

${sig()}`;
}
function bodyFor(lead) {
  return lead.relationship === 'partner_or_client' ? partnerBody(lead) : directClientBody(lead);
}
function subjectFor(lead, variant = 'A') {
  if (lead.relationship === 'partner_or_client') return (variant === 'B' ? `The MBS window for your client base` : `Your clients and the MBS window`).slice(0, 78);
  if (variant === 'B') return `${lead.company} — a January 2027 question`.slice(0, 78);
  const seed = { tin_mismatch_rejections: 'the TIN-mismatch invoice problem at', input_vat_unclaimed: 'your unclaimed input VAT at', hmo_claims_backlog: 'the HMO claims backlog at', e_invoice_rejections: 'e-invoice rejections at', wht_credit_lost: 'lost WHT credits at', wht_credit_certificates: 'WHT credit certificates at', demurrage: 'demurrage vs documentation at', fuel_cost_claims: 'fuel-cost claims at', excluded_from_small_co_relief: 'the small-company-relief exclusion at', vat_reclaim: 'VAT reclaims at' }[lead.pain_signals?.[0]] || 'Your NRS exposure at';
  return `${seed.charAt(0).toUpperCase()}${seed.slice(1)} ${lead.company}`.slice(0, 78);
}
export async function draftOutbound({ limit = 20, stage = 'scored' } = {}) {
  const leads = loadLeads();
  const pending = [];
  for (const lead of leads) {
    if (pending.length >= limit) break;
    if (['disqualified', 'opted_out', 'sent', 'replied', 'qualified'].includes(lead.stage)) continue;
    if (lead.icp_verdict === 'disqualified-or-smallco' && lead.icp_score < 30) continue;
    if ((lead.drafts || []).some(d => d.kind === 'cold' && d.status !== 'rejected')) continue;
    if (!lead.contact_email) { lead.stage = 'needs_contact'; logEvent({ kind: 'copywriter.needs_contact', lead: lead.company }); continue; }
    const variant = variantFor(lead);
    const subject = subjectFor(lead, variant);
    let body = bodyFor(lead);
    if (config.llmProvider !== 'none' && config.llmApiKey) {
      try {
        const out = await complete({ system: 'You write short, specific, respectful B2B cold emails to Nigerian finance leaders. No hype. No invented numbers. Keep the opt-out line. Max 160 words.', user: `Relationship: ${lead.relationship}\nPains/context: ${painPhrases(lead)}\nCompany: ${lead.company}\nRewrite this draft email, keeping the structure, sender block and opt-out line:\n\nSubject: ${subject}\n\n${body}`, maxTokens: 420 });
        if (out && !contentViolation(out) && out.length > 120) body = out.trim();
      } catch (e) { /* keep deterministic draft */ }
    }
    const draft = { id: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, kind: 'cold', lead_id: lead.id, to: lead.contact_email || '', subject, body, status: 'pending_approval', variant, created_at: new Date().toISOString() };
    lead.drafts.push(draft); lead.stage = 'drafted';
    pending.push({ lead: lead.company, id: draft.id, to: draft.to, score: lead.icp_score, variant });
    logEvent({ kind: 'copywriter.drafted', lead: lead.company, variant });
  }
  saveLeads(leads); logEvent({ kind: 'copywriter.run', pending: pending.length });
  return { pending, leads };
}
