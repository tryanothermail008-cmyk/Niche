import { loadLeads, saveLeads, logEvent } from '../store.mjs';
const TARGET = new Set(['healthcare','logistics','fmcg_distribution','oil_gas_services','hospitality','manufacturing','professional_services','ict','energy','construction','agriculture']);
export function scoreLead(lead) {
  let score = 0; const reasons = [];
  if (TARGET.has(lead.sector)) { score += 25; reasons.push(`sector in target list (+25)`); } else reasons.push(`sector ${lead.sector || 'unknown'} outside tier-1 (+0)`);
  if (lead.turnover_ngn >= 5e9) { score += 20; reasons.push('turnover ≥ ₦5bn (+20)'); } else if (lead.turnover_ngn >= 2e9) { score += 15; reasons.push('turnover ≥ ₦2bn (+15)'); } else if (lead.turnover_ngn >= 5e8) { score += 10; reasons.push('turnover ≥ ₦500m (+10)'); } else if (lead.turnover_ngn > 0) { reasons.push('turnover below ₦500m — small-company relief likely, deprioritise'); }
  if (lead.staff >= 100) { score += 10; reasons.push('staff ≥ 100 (+10)'); } else if (lead.staff >= 50) { score += 6; reasons.push('staff ≥ 50 (+6)'); }
  if (lead.vat_registered) { score += 10; reasons.push('VAT registered (+10)'); } else { reasons.push('not VAT registered — likely out of scope (-0)'); }
  if (lead.invoice_volume_monthly >= 5000) { score += 10; reasons.push('≥5k invoices/mo (+10)'); } else if (lead.invoice_volume_monthly >= 1000) { score += 6; reasons.push('≥1k invoices/mo (+6)'); } else if (lead.invoice_volume_monthly > 0) { score += 3; reasons.push('<1k invoices/mo (+3)'); }
  if (/lagos|apapa|victoria island|lekki|ikoyi/i.test(lead.location)) { score += 10; reasons.push('Lagos HQ (+10)'); } else if (/port harcourt|ikeja|apapa|abuja|onitsha|kano/i.test(lead.location)) { score += 6; reasons.push('commerce hub — PHC/Abuja/Onitsha/Kano (+6)'); }
  if (lead.pain_signals?.length >= 2) { score += 15; reasons.push('2+ pain signals (+15)'); } else if (lead.pain_signals?.length === 1) { score += 8; reasons.push('1 pain signal (+8)'); }
  score = Math.min(100, score);
  let verdict = 'tier3-nurture'; if (score >= 75) verdict = 'tier1-call-first'; else if (score >= 55) verdict = 'tier2-email'; else if (score < 30 || !lead.vat_registered) verdict = 'disqualified-or-smallco';
  return { score, verdict, reasons };
}
export function scoreLeads() {
  const leads = loadLeads();
  for (const lead of leads) {
    const { score, verdict, reasons } = scoreLead(lead);
    lead.icp_score = score; lead.icp_verdict = verdict; lead.icp_reasons = reasons;
    if (lead.stage === 'imported' || lead.stage === 'researched') lead.stage = 'scored';
    if (verdict === 'disqualified-or-smallco') lead.stage = 'disqualified';
  }
  saveLeads(leads); logEvent({ kind: 'scoring.run', total: leads.length });
  return { leads };
}
