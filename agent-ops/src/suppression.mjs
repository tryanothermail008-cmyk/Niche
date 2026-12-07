// Suppression list — ONE artifact, checked before every send and every reply.
// Enforces: Rules of Engagement §4 (universal #2), §Lead & data ("One list, checked
// before every send and reply. Entries are permanent unless the contact themselves
// asks, in writing, to be contacted again."), P1, Prohibited actions 13 & 15,
// Reply handling (opt-out: suppress at once, confirmed once, no further contact),
// Migration aid for legacy opted_out/do_not_contact lead flags.
// Deterministic, offline, synchronous (read from local JSON atomically).
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { config } from './config.mjs';
import { logEvent } from './store.mjs';

const FILE = () => path.join(config.dataDir, 'suppression.json');
const REASONS = new Set(['optout', 'hard_bounce', 'soft_bounce_limit', 'hostile', 'manual']);

function load() {
  const fp = FILE();
  if (!fs.existsSync(fp)) return { version: 1, entries: [] };
  try { const d = JSON.parse(fs.readFileSync(fp, 'utf8')); return Array.isArray(d?.entries) ? d : { version: 1, entries: [] }; }
  catch { return { version: 1, entries: [] }; }
}
function save(d) {
  const fp = FILE(); const tmp = fp + '.tmp';
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(d, null, 2)); fs.renameSync(tmp, fp);
}
const normEmail = (e) => String(e || '').trim().toLowerCase();
const normDomain = (d) => { try { return new URL(String(d).startsWith('http') ? d : `https://${d}`).hostname.replace(/^www\./, '').toLowerCase(); } catch { return String(d || '').trim().toLowerCase().replace(/^www\./, ''); } };
const normCompany = (c) => String(c || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();

export function listSuppressions() { return load().entries; }
export function isSuppressed({ email, domain, company } = {}) {
  const d = load(); const e = normEmail(email); const dom = domain ? normDomain(domain) : ''; const co = normCompany(company);
  for (const x of d.entries) {
    if (x.scope === 'address' && e && x.value === e) return { suppressed: true, entry: x };
    if (x.scope === 'domain' && (dom || (e && e.split('@')[1] === x.value))) { const dv = dom || e.split('@')[1]; if (dv === x.value) return { suppressed: true, entry: x }; }
    if (x.scope === 'company' && co && x.value === co) return { suppressed: true, entry: x };
  }
  return { suppressed: false };
}
// Permanent until the contact asks, in writing, to be contacted again.
// Removal therefore requires: who asked, their written evidence, when. No agent may call this.
export function removeSuppression({ id, by, evidence } = {}) {
  if (!id || !by || !evidence) throw new Error('removeSuppression requires id, by and evidence (written request). Permanent otherwise.');
  const d = load(); const i = d.entries.findIndex(x => x.id === id);
  if (i === -1) return { removed: false, reason: 'not found' };
  const [gone] = d.entries.splice(i, 1); save(d);
  logEvent({ kind: 'suppression.removed', id, value: gone.value, scope: gone.scope, by, evidence: String(evidence).slice(0, 300) });
  return { removed: true, entry: gone };
}
export function addSuppression({ scope, value, reason, source = 'system', note = '', company = '' } = {}) {
  if (!['address', 'domain', 'company'].includes(scope)) throw new Error('scope must be address|domain|company');
  if (!REASONS.has(reason)) throw new Error(`reason must be one of ${[...REASONS].join('|')}`);
  const v = scope === 'address' ? normEmail(value) : scope === 'domain' ? normDomain(value) : normCompany(value || company);
  if (!v) throw new Error('empty suppression value');
  const d = load();
  const existing = d.entries.find(x => x.scope === scope && x.value === v);
  if (existing) return { added: false, entry: existing };
  const entry = { id: `sup_${crypto.createHash('sha256').update(scope + ':' + v).digest('hex').slice(0, 12)}`, scope, value: v, reason, source, note: String(note).slice(0, 300), permanent: true, added_at: new Date().toISOString() };
  d.entries.push(entry); save(d);
  logEvent({ kind: 'suppression.added', scope, value: v, reason, source });
  return { added: true, entry };
}
// Absolute opt-out: person + hold on the whole company/domain until the founder lifts it.
export function recordOptout({ email, company, domain, source = 'reply' } = {}) {
  const out = [];
  if (email) out.push(addSuppression({ scope: 'address', value: email, reason: 'optout', source }));
  if (company) out.push(addSuppression({ scope: 'company', value: company, reason: 'optout', source, note: 'company hold after opt-out — founder review required' }));
  else if (domain) out.push(addSuppression({ scope: 'domain', value: domain, reason: 'optout', source, note: 'domain hold after opt-out — founder review required' }));
  return out;
}
// Seed the artifact from legacy lead flags (one-time migration helper, idempotent).
export function seedFromLeads(leads) {
  const d = load(); let added = 0;
  for (const l of leads || []) {
    if (!(l.opted_out || l.do_not_contact)) continue;
    const e = l.contact_email || ''; if (!e) continue;
    const before = d.entries.length;
    const r = addSuppression({ scope: 'address', value: e, reason: 'optout', source: 'legacy_seed', note: `from lead ${l.id || l.company}` });
    if (r.added) added++;
    if (l.company) addSuppression({ scope: 'company', value: l.company, reason: 'optout', source: 'legacy_seed', note: 'company hold — founder review' });
  }
  return { added };
}
