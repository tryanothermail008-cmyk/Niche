import { config } from '../config.mjs';
import { loadLeads, saveLeads, logEvent } from '../store.mjs';
import { complete } from '../llm.mjs';
import { contentViolation } from '../guard.mjs';
const firstName = (n) => (n || '').trim().split(/\s+/)[0] || 'there';
function draftBody(lead) {
  const { avg_invoice_ngn, monthly_invoice_value_ngn, rework_rate_assumption } = (() => {
    const avg = { fmcg_distribution: 180000, logistics: 950000, healthcare: 320000, oil_gas_services: 2400000, hospitality: 85000, manufacturing: 420000, professional_services: 380000, ict: 290000 }[lead.sector] || 150000;
    const n = lead.invoice_volume_monthly || 0; return { avg_invoice_ngn: avg, monthly_invoice_value_ngn: n * avg, rework_rate_assumption: 0.05 };
  })();
  const pains = (lead.pain_signals || []).slice(0, 3).join(', ') || 'e-invoice rejections and unclaimed credits';
  const facts = (lead.dossier?.facts || []).slice(0, 2).map(f => `- ${f}`).join('\n');
  const who = lead.contact_name ? `${lead.contact_name} (${lead.contact_role || 'Finance'})` : 'Finance lead';
  const amt = monthly_invoice_value_ngn ? `~₦${Math.round(monthly_invoice_value_ngn).toLocaleString()} of invoices a month` : 'a meaningful volume of invoices';
  return `${firstName(lead.contact_name)} — I'll keep this short.

I work with ${lead.company || 'Nigerian mid-caps'} finance teams ahead of the NRS e-invoicing enforcement push. The pattern we keep seeing: ${pains}. With ${amt}, even ${Math.round(rework_rate_assumption * 100)}% rework on rejected invoices quietly burns weeks of working capital and adds NRS penalty exposure.

${facts ? `What we know about you:\n${facts}\n\n` : ''}What we do, in plain terms:
1) One-page audit — we quantify exactly which invoices get rejected and why (TIN mismatch, tariff, missing fields), and which input VAT/WHT credits are sitting unclaimed.
2) 90-day fix — we build the pre-validation step (ERP → NRS), clean your customer-TIN master, and reconcile credits so invoices clear first time.
3) Managed TaxOps — we monitor, resubmit, and defend your NRS audit pack monthly. We never touch aggressive structuring — this is ordinary, lawful recovery and compliance.

No deck. I can send a 5-line "what your rejections cost you" sketch based on public signals — would a 15-minute call next week work? Just say a day/time.

If now isn't right, reply "stop" and I won't email you again.

${config.senderName} — ${config.companyName}
${config.companyTagline}
${config.companyWebsite}`;
}
function subjectFor(lead) {
  const base = lead.pain_signals?.[0] || 'invoice rejections';
  const seed = { tin_mismatch_rejections: 'the TIN-mismatch invoice problem at', input_vat_unclaimed: 'your unclaimed input VAT at', hmo_claims_backlog: 'the HMO claims backlog at', e_invoice_rejections: 'e-invoice rejections at', wht_credit_lost: 'lost WHT credits at', wht_credit_certificates: 'WHT credit certificates at', demurrage: 'demurrage vs documentation at', fuel_cost_claims: 'fuel-cost claims at' }[base] || 'your NRS exposure at';
  return `${seed} ${lead.company}`.slice(0, 78);
}
export async function draftOutbound({ limit = 20, stage = 'scored' } = {}) {
  const leads = loadLeads();
  const pending = [];
  for (const lead of leads) {
    if (pending.length >= limit) break;
    if (['disqualified','opted_out','sent','replied','qualified'].includes(lead.stage)) continue;
    if (lead.icp_verdict === 'disqualified-or-smallco' && lead.icp_score < 30) continue;
    if ((lead.drafts || []).some(d => d.kind === 'cold' && d.status !== 'rejected')) continue;
    if (!lead.contact_email) { lead.stage = 'needs_contact'; logEvent({ kind: 'copywriter.needs_contact', lead: lead.company }); continue; }
    const subject = subjectFor(lead);
    let body = draftBody(lead);
    if (config.llmProvider !== 'none' && config.llmApiKey) {
      try {
        const out = await complete({ system: 'You write short, specific, respectful B2B cold emails to Nigerian finance leaders. No hype. No invented numbers except those provided. Always keep the reply-"stop" opt-out line. Max 160 words.', user: `Facts:\n${(lead.dossier?.facts || []).join('\n')}\n\nPains: ${(lead.pain_signals || []).join(', ')}\n\nRewrite this draft email, keeping structure and opt-out line:\n\nSubject: ${subject}\n\n${body}`, maxTokens: 420 });
        if (out && !contentViolation(out) && out.length > 120) body = out.trim();
      } catch (e) { /* keep deterministic draft */ }
    }
    const draft = { id: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, kind: 'cold', lead_id: lead.id, to: lead.contact_email || '', subject, body, status: 'pending_approval', created_at: new Date().toISOString() };
    lead.drafts.push(draft); lead.stage = 'drafted';
    pending.push({ lead: lead.company, id: draft.id, to: draft.to, score: lead.icp_score });
  }
  saveLeads(leads); logEvent({ kind: 'copywriter.run', pending: pending.length });
  return { pending, leads };
}
