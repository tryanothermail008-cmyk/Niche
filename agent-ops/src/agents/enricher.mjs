import fs from 'node:fs';
import { config } from '../config.mjs';
import { loadLeads, saveLeads, logEvent } from '../store.mjs';
import { fetchRules, robotsAllows } from '../politeness.mjs';
// Role inboxes that typically reach a finance/admin gatekeeper — preferred for cold B2B.
const PREFERRED = /info|enquiries|enquiry|contact|finance|accounts|tax|admin|office|hello|enquiries-finance/i;
const AVOID = /no-?reply|noreply|newsletter|careers?|jobs|hr@|press|media|sales|marketing|support|help|abuse|unsubscribe/i;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const MAILTO_RE = /mailto:([^\"'>\s?]+)/gi;
// Pure scoring — unit-testable offline.
export function pickEmail(candidates, domain) {
  const seen = new Set(); const ranked = [];
  const dom = String(domain || '').toLowerCase().replace(/^www\./, '');
  for (const raw of candidates) {
    const e = String(raw || '').trim().toLowerCase().replace(/^<|>$/g, '');
    if (!/^[^@\s]{1,64}@[^@\s]{1,255}\.[a-z]{2,}$/.test(e) || seen.has(e)) continue;
    seen.add(e);
    let score = 0; const local = e.split('@')[0]; const edom = e.split('@')[1];
    if (PREFERRED.test(local)) score += 5;
    if (AVOID.test(local)) score -= 6;
    if (dom && edom === dom) score += 3; else if (dom && (edom.endsWith('.' + dom) || dom.endsWith('.' + edom))) score += 2; else score -= 2;
    ranked.push({ e, score });
  }
  ranked.sort((a, b) => b.score - a.score);
  return ranked.filter(r => r.score > 0).map(r => r.e);
}
async function politeFetch(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'ITECH-Groups-Nigeria research bot (lawful email discovery; contact via site)', Accept: 'text/html' }, signal: AbortSignal.timeout(config.webFetchTimeoutMs || 8000), redirect: 'follow' });
  if (!res.ok) return '';
  const text = await res.text();
  return text.slice(0, 400_000);
}
const CONTACT_PATHS = ['/', '/contact', '/contact-us', '/contactus', '/about', '/about-us', '/company-profile'];
export async function enrichLeads({ limit = 50, web = false } = {}) {
  const leads = loadLeads(); const results = [];
  for (const lead of leads) {
    if (results.length >= limit) break;
    if (lead.contact_email && lead.email_status === 'published_on_site') { results.push({ company: lead.company, status: 'kept' }); continue; }
    if (lead.opted_out || lead.do_not_contact) { results.push({ company: lead.company, status: 'skipped_opted_out' }); continue; }
    const domain = lead.domain || (lead.website ? new URL(lead.website.startsWith('http') ? lead.website : `https://${lead.website}`).hostname.replace(/^www\./, '') : '');
    let found = lead.contact_email ? [lead.contact_email] : [];
    let sourceUrl = lead.email_source || '';
    let robotsBlocked = 0;
    if (lead.website) {
      const base = lead.website.startsWith('http') ? lead.website : `https://${lead.website}`;
      const rules = await fetchRules(base);
      let robotsBlocked = 0;
      for (const path of CONTACT_PATHS) {
        if (found.length) break;
        if (!robotsAllows(rules, path)) { robotsBlocked++; continue; }
        try {
          const html = await politeFetch(new URL(path, base).href);
          const mailto = [...html.matchAll(MAILTO_RE)].map(m => m[1]);
          const plain = [...html.matchAll(EMAIL_RE)].map(m => m[0]);
          const candidates = pickEmail([...mailto, ...plain], domain);
          if (candidates.length) { found = candidates; sourceUrl = new URL(path, base).href; }
        } catch { /* offline / blocked — keep needs_manual */ }
      }
    }
    if (!found.length && web && (config.braveKey || config.serpKey)) {
      const q = encodeURIComponent(`"${lead.company}" official contact email site:${domain} OR email`);
      try {
        const res = config.braveKey
          ? await fetch(`https://api.search.brave.com/res/v1/web/search?q=${q}&count=5`, { headers: { 'X-Subscription-Token': config.braveKey, Accept: 'application/json' }, signal: AbortSignal.timeout(8000) })
          : await fetch(`https://serpapi.com/search.json?engine=google&q=${q}&num=5&api_key=${config.serpKey}&gl=ng`, { signal: AbortSignal.timeout(8000) });
        const data = await res.json().catch(() => null);
        const blob = JSON.stringify(data || {});
        found = pickEmail([...blob.matchAll(EMAIL_RE)].map(m => m[0]), domain);
        if (found.length) sourceUrl = 'web-search';
      } catch { /* keep needs_manual */ }
    }
    if (found.length) {
      lead.contact_email = found[0]; lead.email_status = 'published_on_site'; lead.email_source = sourceUrl || `auto-enriched ${new Date().toISOString()}`; lead.last_enriched_at = new Date().toISOString();
      if (lead.stage === 'needs_contact') lead.stage = 'imported';
      results.push({ company: lead.company, status: 'found', email: lead.contact_email });
      logEvent({ kind: 'enricher.found', lead: lead.company, email: lead.contact_email });
    } else {
      lead.email_status = robotsBlocked === CONTACT_PATHS.length ? 'robots_disallowed' : 'needs_manual_contact';
      results.push({ company: lead.company, status: lead.email_status });
      logEvent({ kind: robotsBlocked === CONTACT_PATHS.length ? 'enricher.robots_disallowed' : 'enricher.miss', lead: lead.company });
    }
  }
  saveLeads(leads);
  return { results, leads };
}
