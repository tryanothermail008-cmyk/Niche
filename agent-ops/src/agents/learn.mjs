// The learning loop.
// Every operation the system performs is already logged to data/events.jsonl
// and data/leads.json. This module reads those two stores, distils what
// worked and what did not, and writes:
//   - logs/learning-<timestamp>.md   a human-readable report + proposals
//   - data/learning.json             machine-usable hints (only with `--apply`)
// It NEVER changes code, weights or copy by itself. Hints take effect only
// where the rest of the system reads learning.json (currently: the Responder's
// FAQ section ranking). Delete agent-ops/data/learning.json to revert.
import fs from 'node:fs'; import path from 'node:path';
import { config } from '../config.mjs';
import { loadLeads, loadEvents, logEvent } from '../store.mjs';

const OUT = 'learning.json';
const learningPath = () => path.join(config.dataDir, OUT);
export function loadLearning() { try { return JSON.parse(fs.readFileSync(learningPath(), 'utf8')); } catch { return null; } }
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);
const bandOf = (s) => (s >= 75 ? '75+' : s >= 60 ? '60-74' : s >= 45 ? '45-59' : '<45');

export function analyze() {
  const leads = loadLeads();
  const events = loadEvents();
  const contacted = leads.filter(l => (l.thread || []).some(m => m.direction === 'out') || (l.drafts || []).some(d => d.status === 'sent' || d.status === 'approved_dryrun') || ['sent', 'replied', 'answer_drafted'].includes(l.stage));
  const replied = contacted.filter(l => (l.thread || []).some(m => m.direction === 'in') || ['replied', 'answer_drafted'].includes(l.stage));
  const optedOut = contacted.filter(l => l.opted_out || l.do_not_contact);
  const meetings = contacted.filter(l => l.last_reply_class === 'meeting');
  const interested = contacted.filter(l => ['interested', 'pricing', 'meeting'].includes(l.last_reply_class));

  const groupBy = (arr, fn) => arr.reduce((m, x) => ((m[fn(x)] = (m[fn(x)] || 0) + 1), m), {});
  const contactedByTier = groupBy(contacted, l => l.icp_verdict || 'unscored');
  const repliedByTier = groupBy(replied, l => l.icp_verdict || 'unscored');
  const tierRates = Object.keys(contactedByTier).map(t => ({ tier: t, contacted: contactedByTier[t], replied: repliedByTier[t] || 0, rate: pct(repliedByTier[t] || 0, contactedByTier[t]) })).sort((a, b) => b.rate - a.rate);
  const bandGroups = {};
  for (const l of contacted) { const b = bandOf(l.icp_score || 0); (bandGroups[b] ||= { contacted: 0, replied: 0 }).contacted++; }
  for (const l of replied) { const b = bandOf(l.icp_score || 0); (bandGroups[b] ||= { contacted: 0, replied: 0 }).replied++; }
  const bandRates = Object.entries(bandGroups).map(([band, v]) => ({ band, contacted: v.contacted, replied: v.replied, rate: pct(v.replied, v.contacted) }));

  const sectorC = groupBy(contacted, l => l.sector || 'unknown');
  const sectorR = groupBy(replied, l => l.sector || 'unknown');
  const sectorRates = Object.keys(sectorC).map(s => ({ sector: s, contacted: sectorC[s], replied: sectorR[s] || 0, rate: pct(sectorR[s] || 0, sectorC[s]) })).sort((a, b) => b.contacted - a.contacted);

  // Fastest positive signals: outbound subjects that were followed by a human reply
  const repliedSubjects = [];
  for (const l of replied) {
    const firstOut = (l.thread || []).find(m => m.direction === 'out');
    if (firstOut && firstOut.subject && firstOut.subject !== '(reply)') repliedSubjects.push({ subject: firstOut.subject, company: l.company, class: l.last_reply_class || '?' });
  }

  // Subject-variant performance (A vs B, tagged at draft time)
  const coldVariant = (l) => { const d = (l.drafts || []).find(d => d.kind === 'cold'); return (d && d.variant) || 'untagged'; };
  const varC = groupBy(contacted, coldVariant); const varR = groupBy(replied, coldVariant);
  const variantRates = Object.keys(varC).map(v => ({ variant: v, contacted: varC[v], replied: varR[v] || 0, rate: pct(varR[v] || 0, varC[v]) })).sort((a, b) => b.rate - a.rate);

  // Days to first reply (where timestamps exist)
  const deltas = [];
  for (const l of replied) {
    const out = (l.thread || []).find(m => m.direction === 'out'); const inc = (l.thread || []).find(m => m.direction === 'in');
    if (out && inc) { const d = (Date.parse(inc.at) - Date.parse(out.at)) / 86400000; if (Number.isFinite(d) && d >= 0) deltas.push(d); }
  }
  const avgDaysToReply = deltas.length ? Math.round((deltas.reduce((a, b) => a + b, 0) / deltas.length) * 10) / 10 : null;

  // FAQ sections the Responder used on threads that later turned positive
  const faqHits = {};
  for (const e of events) if (e.kind === 'responder.drafted' && e.section && ['interested', 'meeting', 'pricing'].includes(e.class)) faqHits[e.section] = (faqHits[e.section] || 0) + 1;
  const faqBoost = Object.fromEntries(Object.entries(faqHits).map(([k, v]) => [k, Math.min(3, v)]));

  const proposals = [];
  if (contacted.length >= 5) {
    const best = tierRates[0]; const worst = tierRates[tierRates.length - 1];
    if (best && worst && best.tier !== worst.tier && best.rate - worst.rate >= 20) proposals.push(`Tier “${best.tier}” replied at ${best.rate}% vs “${worst.tier}” at ${worst.rate}% — concentrate this month's sending on “${best.tier}” and rework the “${worst.tier}” subject line/angle before contacting them.`);
    const lowBand = bandRates.find(b => b.band === '<45');
    if (lowBand && lowBand.contacted >= 3 && lowBand.rate === 0) proposals.push(`Leads scoring <45 produced 0/${lowBand.contacted} replies — stop drafting for this band until ICP rules change; review your scoring weights with a human before re-including them.`);
    const optRate = pct(optedOut.length, contacted.length);
    if (optRate >= 10) proposals.push(`Opt-out rate is ${optRate}% — pause outbound for a week, tighten the target list (fewer, better-matched role inboxes), and rewrite the opener; do NOT tighten send volume upward until this drops under 5%.`);
  } else {
    proposals.push(`Only ${contacted.length} leads contacted so far — no statistically meaningful learning yet. The loop starts paying off after ~20 sends and a few replies. Keep sending in small, human-reviewed batches.`);
  }
  if (meetings.length > 0) proposals.push(`${meetings.length} meeting/demo request(s) detected — open the outbox NOW and answer same-day; every hour of delay measurably cools warm replies.`);
  if (interested.length > meetings.length) proposals.push(`${interested.length - meetings.length} interested-but-not-meeting replies are waiting — nudge each with the 3-bullet audit offer (see knowledge/faq.md) within 48h.`);

  return {
    generated_at: new Date().toISOString(),
    totals: { leads: leads.length, contacted: contacted.length, replied: replied.length, meetings: meetings.length, interested: interested.length, opted_out: optedOut.length, avg_days_to_reply: avgDaysToReply },
    reply_rate_pct: pct(replied.length, contacted.length),
    by_tier: tierRates, by_band: bandRates, by_sector: sectorRates, by_variant: variantRates,
    replied_subjects: repliedSubjects.slice(0, 10),
    faq_boost_proposed: faqBoost,
    proposals
  };
}

export function renderReport(a) {
  const line = (s) => s;
  const rows = (arr, cols) => arr.map(r => `| ${cols.map(c => r[c]).join(' | ')} |`).join('\n');
  return [
    `# AgentOps — learning report ${a.generated_at.slice(0, 10)}`,
    `> Generated from ${a.totals.leads} leads / ${a.totals.contacted} contacted. **Proposed** tuning — nothing is applied unless you run \`node agent-ops/src/cli.mjs learn --apply\` (reversible: delete agent-ops/data/learning.json).`,
    '',
    `## Headline`,
    `- Contacted ${a.totals.contacted} · replied ${a.totals.replied} (${a.reply_rate_pct}%) · meeting/demo ${a.totals.meetings} · positive-ish ${a.totals.interested} · opt-outs ${a.totals.opted_out} · avg days-to-reply ${a.totals.avg_days_to_reply ?? 'n/a'}`,
    '',
    `## By tier`, '| tier | contacted | replied | reply % |', '|---|---|---|---|', rows(a.by_tier, ['tier', 'contacted', 'replied', 'rate']), '',
    `## By ICP band`, '| band | contacted | replied | reply % |', '|---|---|---|---|', rows(a.by_band, ['band', 'contacted', 'replied', 'rate']), '',
    `## By sector`, '| sector | contacted | replied | reply % |', '|---|---|---|---|', rows(a.by_sector, ['sector', 'contacted', 'replied', 'rate']), '',
    `## By subject variant`, '| variant | contacted | replied | reply % |', '|---|---|---|---|', rows(a.by_variant || [], ['variant', 'contacted', 'replied', 'rate']), '',
    `## Subjects that preceded replies`, ...(a.replied_subjects.length ? a.replied_subjects.map(s => `- “${s.subject}” → ${s.company} (${s.class})`) : ['- (none yet)']), '',
    `## FAQ sections that earned positive replies (proposed responder boost)`, ...(Object.keys(a.faq_boost_proposed).length ? Object.entries(a.faq_boost_proposed).map(([k, v]) => `- ${k}: +${v}`) : ['- (no data yet — responder will record the section it uses from now on)']), '',
    `## Proposed actions (human decides)`, ...a.proposals.map(p => `- ${p}`), ''
  ].map(line).join('\n');
}

export function learn({ apply = false, revert = false } = {}) {
  if (revert) { try { fs.unlinkSync(learningPath()); } catch {} logEvent({ kind: 'learn.reverted' }); return { reverted: true }; }
  const a = analyze();
  const md = renderReport(a);
  const file = path.join(config.root, 'agent-ops', 'logs', `learning-${Date.now()}.md`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, md);
  logEvent({ kind: 'learn.ran', file, apply, contacted: a.totals.contacted, replied: a.totals.replied });
  if (apply) {
    fs.writeFileSync(learningPath(), JSON.stringify({ generated_at: a.generated_at, faqBoost: a.faq_boost_proposed, stats: a.totals }, null, 2));
    logEvent({ kind: 'learn.applied', file: learningPath() });
  }
  return { analysis: a, report: file, applied: apply };
}
