import { config } from '../config.mjs';
import { loadLeads, saveLeads, logEvent } from '../store.mjs';
import { fetchRules, robotsAllows } from '../politeness.mjs';
export function estimateInvoiceLoad(lead) {
  // Assumption labelled clearly for copy and for the buyer to sanity-check
  const n = lead.invoice_volume_monthly || 0;
  const avg = { fmcg_distribution: 180000, logistics: 950000, healthcare: 320000, oil_gas_services: 2400000, hospitality: 85000, manufacturing: 420000, professional_services: 380000, ict: 290000 }[lead.sector] || 150000;
  return { avg_invoice_ngn: avg, monthly_invoice_value_ngn: n * avg, rework_rate_assumption: 0.05 };
}
async function fetchSite(url) {
  const res = await fetch(url.startsWith('http') ? url : `https://${url}`, { signal: AbortSignal.timeout(config.webFetchTimeoutMs), redirect: 'follow', headers: { 'user-agent': `${config.companyName} research bot (contact: ${config.replyTo})` } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = (await res.text()).slice(0, 300000);
  const grab = (rx) => (html.match(rx)?.[1] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return { title: grab(/<title[^>]*>([^<]*)<\/title>/i), description: grab(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i), text_sample: html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 1200) };
}
export async function researchLeads({ limit = 25, web = false } = {}) {
  const leads = loadLeads();
  const updated = [];
  for (const lead of leads) {
    if (updated.length >= limit) break;
    if (lead.dossier && lead.dossier.sources?.length) continue;
    const facts = []; const sources = [];
    facts.push(`Sector: ${lead.sector || 'unknown'} · Turnover: ₦${lead.turnover_ngn.toLocaleString()} · Staff: ${lead.staff} · Invoices/month: ${lead.invoice_volume_monthly} · VAT: ${lead.vat_registered ? 'registered' : 'not registered'} · Location: ${lead.location}`);
    const { avg_invoice_ngn, monthly_invoice_value_ngn, rework_rate_assumption } = estimateInvoiceLoad(lead);
    facts.push(`Assumed avg invoice ₦${avg_invoice_ngn.toLocaleString()} → ~₦${Math.round(monthly_invoice_value_ngn).toLocaleString()} billed/month; rework assumption ${Math.round(rework_rate_assumption * 100)}%.`);
    if (lead.pain_signals?.length) facts.push(`Stated pain signals (from list): ${lead.pain_signals.join(', ')}.`);
    if (web && lead.website) {
      try {
        const path = new URL(lead.website.startsWith('http') ? lead.website : `https://${lead.website}`).pathname || '/';
        const rules = await fetchRules(lead.website);
        if (!robotsAllows(rules, path)) { facts.push('Website fetch skipped: robots.txt disallows our bot (left for manual review).'); } else {
          const site = await fetchSite(lead.website); if (site.title) facts.push(`Website title: ${site.title}`); if (site.description) facts.push(`Site meta: ${site.description}`); sources.push(lead.website); } } catch (e) { facts.push(`Website fetch failed: ${e.message} (left for manual review).`); }
    }
    lead.dossier = { facts, sources: [...new Set(sources)], researched_at: new Date().toISOString() };
    lead.stage = lead.stage === 'imported' ? 'researched' : lead.stage;
    updated.push(lead.id);
  }
  saveLeads(leads); logEvent({ kind: 'research.run', updated: updated.length, web });
  return { updated, leads };
}
