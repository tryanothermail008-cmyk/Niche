#!/usr/bin/env node
// Merge lawful target-list CSVs (CAC-furnished exports, press compiles, hand-built lists) into one
// agent-ops-importable CSV. Deterministic, offline, no network. Dedupes by RC number when present,
// otherwise by normalised company token. Never invents rows.
//
// Usage:
//   node agent-ops/scripts/merge-targets.mjs input1.csv [input2.csv ...] [--out targets-import.csv] [--min-turnover 500000000]
import fs from 'node:fs'; import path from 'node:path'; import { parseCsv } from '../src/csv.mjs';
const argv = process.argv.slice(2);
const VALUE_FLAGS = new Set(['out', 'min-turnover']);
const flags = {}; const inputs = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) { const name = a.slice(2); if (VALUE_FLAGS.has(name)) { flags[name] = argv[++i]; } else { flags[name] = true; } }
  else inputs.push(a);
}
const outPath = flags.out || 'agent-ops/data/targets-import.csv';
const minTurnover = Number(flags['min-turnover'] || 0);
const SYNONYMS = {
  company: ['company', 'company name', 'name', 'organisation', 'organization', 'entity', 'business name'],
  rc_number: ['rc', 'rc number', 'rc no', 'registration number', 'cac number', 'cac rc'],
  website: ['website', 'url', 'domain', 'web'],
  sector: ['sector', 'industry', 'subsector'],
  turnover_ngn: ['turnover', 'turnover_ngn', 'turnover ngn', 'revenue', 'annual revenue', 'gross earnings', 'sales', 'annual turnover'],
  staff: ['staff', 'employees', 'headcount', 'no of staff'],
  vat_registered: ['vat registered', 'vat_registered', 'vat', 'vatable'],
  invoice_volume_monthly: ['invoice volume', 'invoice_volume_monthly', 'invoices/month', 'invoices per month', 'invoice count'],
  location: ['location', 'address', 'town', 'city', 'state', 'head office', 'headquarters'],
  contact_name: ['contact name', 'contact_name', 'contact', 'finance contact', 'head of finance'],
  contact_role: ['contact role', 'contact_role', 'role', 'designation', 'position', 'job title'],
  contact_email: ['contact email', 'contact_email', 'email', 'finance email', 'email address'],
  pain_signals: ['pain signals', 'pain_signals', 'pains']
};
const normKey = (s) => String(s || '').trim().toLowerCase().replace(/[\s_-]+/g, ' ');
const rcNorm = (s) => String(s || '').toUpperCase().replace(/\s+/g, '').replace(/^RC0*/, 'RC');
const companyToken = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim()
  .replace(/\b(plc|ltd|limited|company|nigeria|nig|enterprises|group|co)\b/g, '').replace(/\s+/g, ' ').trim();
const num = (s) => Number(String(s || '').replace(/[^\d.]/g, '')) || 0;
const CANON_SECTOR = {
  'fmcg': 'fmcg_distribution', 'fmcg distribution': 'fmcg_distribution', 'consumer goods': 'fmcg_distribution', 'retail': 'fmcg_distribution', 'distribution': 'fmcg_distribution',
  'logistics': 'logistics', 'transport': 'logistics', 'haulage': 'logistics', 'courier': 'logistics', 'aviation services': 'logistics', 'aviation handling': 'logistics',
  'oil and gas': 'oil_gas_services', 'oil & gas': 'oil_gas_services', 'oil gas': 'oil_gas_services', 'oil gas services': 'oil_gas_services', 'marine': 'oil_gas_services', 'offshore': 'oil_gas_services',
  'hospitality': 'hospitality', 'hotel': 'hospitality', 'hotels': 'hospitality', 'tourism': 'hospitality',
  'healthcare': 'healthcare', 'hospital': 'healthcare', 'hospitals': 'healthcare', 'pharma': 'healthcare', 'pharmaceutical': 'healthcare', 'hmo': 'healthcare', 'medical': 'healthcare',
  'ict': 'ict', 'technology': 'ict', 'it': 'ict', 'it services': 'ict', 'software': 'ict', 'telecoms': 'ict',
  'professional services': 'professional_services', 'audit': 'professional_services', 'advisory': 'professional_services', 'accounting': 'professional_services', 'legal': 'professional_services', 'consulting': 'professional_services',
  'manufacturing': 'manufacturing', 'industrial': 'manufacturing', 'industrial goods': 'manufacturing', 'conglomerate': 'manufacturing', 'fmcg manufacturing': 'manufacturing',
  'agriculture': 'agriculture', 'agri': 'agriculture', 'agro': 'agriculture',
  'energy': 'energy', 'power': 'energy', 'construction': 'construction', 'infrastructure': 'construction'
};
function mapRow(raw) {
  const normRow = {};
  for (const [k, v] of Object.entries(raw)) normRow[normKey(k)] = v;
  const pick = (field) => { for (const syn of SYNONYMS[field]) { if (normRow[syn] != null && String(normRow[syn]).trim() !== '') return String(normRow[syn]).trim(); } return ''; };
  const turnover = num(pick('turnover_ngn'));
  if (minTurnover && turnover > 0 && turnover < minTurnover) return null;
  const sectorRaw = normKey(pick('sector'));
  const sector = CANON_SECTOR[sectorRaw] || sectorRaw.replace(/ /g, '_') || 'unknown';
  const rc = rcNorm(pick('rc_number'));
  return {
    company: pick('company'), rc_number: rc, website: pick('website'), sector,
    turnover_ngn: turnover, staff: num(pick('staff')), vat_registered: /^(yes|true|1|vat)$/i.test(pick('vat_registered')) ? 'yes' : '',
    invoice_volume_monthly: num(pick('invoice_volume_monthly')), location: pick('location'),
    contact_name: pick('contact_name'), contact_role: pick('contact_role'), contact_email: pick('contact_email').toLowerCase(),
    pain_signals: pick('pain_signals'), source_file: ''
  };
}
const header = ['company','website','sector','turnover_ngn','staff','vat_registered','invoice_volume_monthly','location','contact_name','contact_role','contact_email','pain_signals','rc_number','source_file'];
const seen = new Map(); const rowsOut = []; let skipped = 0;
for (const file of inputs) {
  if (!fs.existsSync(file)) { console.error(`skip missing: ${file}`); skipped++; continue; }
  const parsed = parseCsv(fs.readFileSync(file, 'utf8'));
  for (const raw of parsed) {
    const row = mapRow(raw);
    if (!row || !row.company) { skipped++; continue; }
    row.source_file = path.basename(file);
    const key = row.rc_number ? `rc:${row.rc_number}` : `co:${companyToken(row.company)}`;
    const existing = seen.get(key);
    if (existing) {
      const rank = (r) => (r.contact_email ? 4 : 0) + (r.turnover_ngn ? 2 : 0) + (r.staff ? 1 : 0);
      if (rank(row) > rank(existing)) { rowsOut[rowsOut.indexOf(existing)] = row; seen.set(key, row); }
      continue;
    }
    seen.set(key, row); rowsOut.push(row);
  }
}
fs.mkdirSync(path.dirname(outPath), { recursive: true });
const esc = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
fs.writeFileSync(outPath, [header.join(','), ...rowsOut.map(r => header.map(h => esc(r[h])).join(','))].join('\n') + '\n');
console.log(JSON.stringify({ inputs: inputs.length, written: rowsOut.length, skipped, out: outPath }, null, 2));
