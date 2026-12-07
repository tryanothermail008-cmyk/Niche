import fs from 'node:fs'; import path from 'node:path'; import { loadLeads, logEvent, loadEvents } from '../store.mjs'; import { config } from '../config.mjs';
export function buildReport() {
  const leads = loadLeads();
  const by = (fn) => leads.reduce((m, l) => ((m[fn(l)] = (m[fn(l)] || 0) + 1), m), {});
  const stage = by(l => l.stage || 'unknown');
  const verdict = by(l => l.icp_verdict || 'unscored');
  const pending = leads.flatMap(l => (l.drafts || []).filter(d => d.status === 'pending_approval')).length;
  const replied = leads.filter(l => l.stage === 'replied').length;
  const avgScore = leads.length ? Math.round(leads.reduce((a, l) => a + (l.icp_score || 0), 0) / leads.length) : 0;
  const lines = [
    `# TaxOps Pipeline Report — ${new Date().toISOString().slice(0, 10)}`,
    '',
    `- Leads: ${leads.length} · Avg ICP: ${avgScore} · Pending approvals: ${pending} · Replied: ${replied}`,
    '',
    '## By stage', ...Object.entries(stage).sort((a,b)=>b[1]-a[1]).map(([k,v]) => `- ${k}: ${v}`),
    '',
    '## By ICP verdict', ...Object.entries(verdict).sort((a,b)=>b[1]-a[1]).map(([k,v]) => `- ${k}: ${v}`),
    '',
    '## Tier-1 call list', ...leads.filter(l => l.icp_verdict === 'tier1-call-first').slice(0, 10).map(l => `- [${l.icp_score}] ${l.company} — ${l.contact_name || 'TBD'} (${l.contact_role || 'Finance'}) — ${l.contact_email || 'no email'}`),
    '',
    '## Replied — needs a human', ...leads.filter(l => l.stage === 'replied').map(l => `- ${l.company} — class: ${l.last_reply_class || 'n/a'} — ${l.contact_email || ''}`),
    ''
  ];
  const md = lines.join('\n');
  const file = path.join(config.root, 'agent-ops', 'logs', `report-${Date.now()}.md`);
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, md);
  logEvent({ kind: 'report.built', file });
  return { markdown: md, file };
}
