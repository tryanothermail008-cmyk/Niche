import fs from 'node:fs'; import path from 'node:path'; import { parseCsv } from '../csv.mjs'; import { loadLeads, saveLeads, leadKey, logEvent } from '../store.mjs'; import { config } from '../config.mjs';
import crypto from 'node:crypto';
import { isSuppressed } from '../suppression.mjs';
const PAIN = new Set(['tin_mismatch_rejections','input_vat_unclaimed','hmo_claims_backlog','fuel_cost_claims','demurrage','e_invoice_rejections','wht_credit_lost','multi_branch','wht_credit_certificates','quarterly_audits','vat_reclaim','vat_reclaim','excluded_from_small_co_relief','payroll_reporting','not_vat_registered','unclear_records','ndpa_scope']);
const norm = (s) => (s || '').trim();
const domainOf = (website) => { try { return new URL(website.startsWith('http') ? website : `https://${website}`).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
export function normalizeLead(raw, source = 'csv') {
  const website = norm(raw.website);
  const domain = domainOf(website);
  const turnover = Number(String(raw.turnover_ngn || '').replace(/[^\d.]/g, '')) || 0;
  const staff = Number(String(raw.staff || '').replace(/[^\d.]/g, '')) || 0;
  const inv = Number(String(raw.invoice_volume_monthly || '').replace(/[^\d.]/g, '')) || 0;
  const lead = {
    id: '', source, company: norm(raw.company), website, domain,
    sector: norm(raw.sector).toLowerCase(), turnover_ngn: turnover, staff,
    vat_registered: /^(yes|true|1)$/i.test(norm(raw.vat_registered)),
    invoice_volume_monthly: inv, location: norm(raw.location),
    contact_name: norm(raw.contact_name), contact_role: norm(raw.contact_role || raw.role),
    contact_email: norm(raw.contact_email).toLowerCase(),
    pain_signals: norm(raw.pain_signals).split(';').map(s => s.trim()).filter(s => PAIN.has(s)),
    relationship: norm(raw.relationship || 'direct_client'),
    email_status: norm(raw.email_status || ''),
    email_source: norm(raw.email_source || ''),
    stage: 'imported', icp_score: null, icp_reasons: [], opted_out: false, do_not_contact: false,
    dossier: null, drafts: [], thread: [],
    created_at: new Date().toISOString()
  };
  const key = leadKey(lead) || lead.company || String(Math.random());
  lead.id = `lead_${crypto.createHash('sha256').update(key).digest('hex').slice(0, 12)}`;
  return lead;
}
export function importCsv(csvPath) {
  const text = fs.readFileSync(csvPath, 'utf8');
  const rows = parseCsv(text).map(r => normalizeLead(r, 'csv'));
  const leads = loadLeads(); const byKey = new Map(leads.map(l => [leadKey(l), l]));
  let added = 0, merged = 0, suppressed = 0;
  for (const raw of rows) {
    if (!raw.company) continue;
    if (isSuppressed({ email: raw.contact_email, domain: raw.domain || raw.website, company: raw.company }).suppressed) { suppressed++; continue; }
    const k = leadKey(raw);
    if (byKey.has(k)) {
      const cur = byKey.get(k);
      const keep = { ...cur, ...raw, id: cur.id, stage: cur.stage, thread: cur.thread, drafts: cur.drafts, dossier: cur.dossier, opted_out: cur.opted_out, do_not_contact: cur.do_not_contact };
      const idx = leads.findIndex(l => l.id === cur.id); leads[idx] = keep; byKey.set(k, keep); merged++;
    } else { leads.push(raw); byKey.set(k, raw); added++; }
  }
  saveLeads(leads); logEvent({ kind: 'prospecting.import', csvPath, added, merged, suppressed, total: leads.length });
  return { added, merged, suppressed, total: leads.length, leads };
}
export async function discover(query, { limit = 10, web = false } = {}) {
  if (!web || !(config.braveKey || config.serpKey)) return { created: [], skipped: query, note: 'No search API key configured. Provide a CSV (import) or set BRAVE_API_KEY/SERPAPI_KEY and pass --web.' };
  const results = [];
  if (config.braveKey) {
    const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${Math.min(limit, 20)}`;
    const res = await fetch(url, { headers: { 'X-Subscription-Token': config.braveKey, Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
    if (res.ok) { const data = await res.json(); for (const r of data?.web?.results || []) results.push({ title: r.title, url: r.url, description: r.description }); }
  } else if (config.serpKey) {
    const url = `https://serpapi.com/search.json?engine=google&q=${encodeURIComponent(query)}&num=${Math.min(limit, 10)}&api_key=${config.serpKey}&gl=ng`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (res.ok) { const data = await res.json(); for (const r of data?.organic_results || []) results.push({ title: r.title, url: r.link, description: r.snippet }); }
  }
  const leads = loadLeads();
  const created = [];
  for (const r of results.slice(0, limit)) {
    const domain = domainOf(r.url); if (!domain) continue;
    const lead = normalizeLead({ company: r.title.split(/[-|–—]/)[0].trim(), website: r.url, sector: '', location: 'Nigeria', pain_signals: '' }, 'web_search');
    lead.dossier = { facts: [`Search hit: ${r.title} — ${r.description || ''}`], sources: [r.url], discovered_at: new Date().toISOString() };
    if (!leads.find(l => leadKey(l) === leadKey(lead))) { leads.push(lead); created.push(lead); }
  }
  saveLeads(leads); logEvent({ kind: 'prospecting.discover', query, web, created: created.length });
  return { created, skipped: null };
}
