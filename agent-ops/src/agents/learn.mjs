// The learning loop — bounded to the three improvement channels in the Rules.
// Channels (Rules §Improvement framework):
//   1 SELF-TUNING (automatic): FAQ answer ranking (capped +3 positions) only. Fully
//     logged, one-command revert (`learn --revert`), reversible; auto-revert if two
//     consecutive reports decline. Guard rules / opt-out / escalation triggers /
//     window / caps / roster / this document are READ-ONLY to this module.
//   2 PROPOSALS (agent proposes, founder approves): scoring weights, templates,
//     playbook answers, thresholds. Evidence thresholds enforced below; nothing is
//     applied; each proposal carries the 6-field format and status PROPOSED.
//   3 RULE CHANGES (founder only): never emitted for self-change; founder + counsel
//     only (Rules §Channel 3). Not attempted here — logged as a reminder line only.
import fs from 'node:fs'; import path from 'node:path';
import { config } from '../config.mjs';
import { loadLeads, loadEvents, logEvent } from '../store.mjs';

const OUT = 'learning.json';
const learningPath = () => path.join(config.dataDir, OUT);
export function loadLearning() { try { return JSON.parse(fs.readFileSync(learningPath(), 'utf8')); } catch { return null; } }
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);
const bandOf = (s) => (s >= 75 ? '75+' : s >= 60 ? '60-74' : s >= 45 ? '45-59' : '<45');

// Hard scope check — Channel 1 may write ONLY these keys. Tested; violations throw.
export const CHANNEL1_KEYS = new Set(['faqBoost', 'generated_at', 'stats', 'history']);
export function assertChannel1Scope(obj) {
  for (const k of Object.keys(obj || {})) if (!CHANNEL1_KEYS.has(k)) throw new Error(`Channel-1 scope violation: learner may not write "${k}" — guard rules, caps, window, roster and thresholds are read-only to the learner`);
}
const proposal = (channel, observed, suggested, why, risks, test, undo, evidence) => ({ channel, observed, suggested, why, risks, test, undo, evidence, status: 'PROPOSED' });

export function analyze() {
  const leads = loadLeads(); const events = loadEvents();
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
  const coldVariant = (l) => { const d = (l.drafts || []).find(d => d.kind === 'cold'); return (d && d.variant) || 'untagged'; };
  const varC = groupBy(contacted, coldVariant); const varR = groupBy(replied, coldVariant);
  const variantRates = Object.keys(varC).map(v => ({ variant: v, contacted: varC[v], replied: varR[v] || 0, rate: pct(varR[v] || 0, varC[v]) })).sort((a, b) => b.rate - a.rate);

  const proposals = [];
  // --- Channel 2 evidence thresholds (Rules §Evidence thresholds) ---
  const maxSectorContacts = Math.max(0, ...sectorRates.map(s => s.contacted));
  const sectorPositive = Math.max(0, ...sectorRates.map(s => s.replied));
  if (contacted.length >= 100 && sectorPositive >= 10) {
    proposals.push(proposal(2, `${sectorRates[0]?.sector}: ${sectorRates[0]?.rate}% reply over ${sectorRates[0]?.contacted} sends`, `Weight sector "${sectorRates[0]?.sector}" higher in ICP scoring; de-weight the weakest reply sector`, 'Reply/meeting data, ≥100 sends with ≥10 positive outcomes', 'Scoring bias; small-sample sectors', 'Backtest on existing outcomes; compare rankings before/after; check on golden set', 'Revert via git (scoring weights are code) or founder edit', { sends: contacted.length, positives: sectorPositive }));
  } else if (contacted.length > 0) {
    proposals.push(proposal(1, `Only ${contacted.length}/100 sends needed for a firm sector signal (${sectorPositive}/10 positives)`, 'No recommendation yet — hypothesis only; revisit at 100 sends / 10 positives', 'Below the Channel-2 evidence threshold (Rules §Evidence) — must not recommend', 'Premature weight change', 'n/a', 'n/a', { sends: contacted.length, positives: sectorPositive }));
  }
  for (const v of variantRates) {
    if (v.variant === 'untagged') continue;
    if (v.contacted >= 680) proposals.push(proposal(2, `variant ${v.variant}: ${v.rate}% over ${v.contacted} sends`, `Shift bandit allocation toward variant ${v.variant} (allocation only, 10% control retained)`, '≥680 sends/variant = firm conclusion', 'Local maximum; list-fatigue', 'Continue 10% fixed control; review at next cycle', 'Re-balance traffic back (config/code)', { sends: v.contacted, rate: v.rate }));
    else if (v.contacted >= 150) proposals.push(proposal(1, `variant ${v.variant}: hint only (${v.contacted}/680 sends)`, `Watch variant ${v.variant}; do not reallocate yet`, '150+ but <680 — hint, not conclusion', 'Noise-chasing', 'Keep control; re-measure at 680', 'n/a', { sends: v.contacted }));
  }
  if (meetings.length >= 15) {
    proposals.push(proposal(2, `${meetings.length} meetings logged`, 'Re-fit ICP weights on meetings (not replies) — founder reviews before/after rankings', '≥15 meetings = threshold for weight change', 'Overfitting to early meetings; sector skew', 'Compare predicted vs held-out meetings; golden set must stay green', 'Revert via git', { meetings: meetings.length }));
  }
  if (contacted.length >= 5) {
    const optRate = pct(optedOut.length, contacted.length);
    if (optRate >= 10) proposals.push(proposal(2, `Opt-out rate ${optRate}%`, 'Pause outbound a week; tighten list; rewrite subject/opener — do NOT raise volume', '≥10% opt-out = targeting/copy defect', 'Domain reputation burn', 'Hold volume; re-measure at next 20 sends', 'n/a', { optRate }));
  } else {
    proposals.push(proposal(1, `Only ${contacted.length} leads contacted`, 'No statistically meaningful learning yet; keep small human-reviewed batches', '<20 sends — noise', 'Premature optimisation', 'n/a', 'n/a', { sends: contacted.length }));
  }
  // --- Channel 1: FAQ ranking boost (auto, capped, reversible) ---
  const faqHits = {};
  for (const e of events) if (e.kind === 'responder.drafted' && e.section && ['interested', 'meeting', 'pricing'].includes(e.class)) faqHits[e.section] = (faqHits[e.section] || 0) + 1;
  const faqBoost = Object.fromEntries(Object.entries(faqHits).map(([k, v]) => [k, Math.min(3, v)]));
  const prev = loadLearning();
  const history = [...(prev?.history || []), { at: new Date().toISOString(), contacted: contacted.length, replied: replied.length, meetings: meetings.length, reply_rate_pct: pct(replied.length, contacted.length) }].slice(-6);
  const twoDeclines = history.length >= 3 && history[history.length - 1].reply_rate_pct < history[history.length - 2].reply_rate_pct && history[history.length - 2].reply_rate_pct < history[history.length - 3].reply_rate_pct;
  // Auto-revert (Channel 1 safeguard: two consecutive declines after an applied change)
  const autoReverted = twoDeclines && prev?.faqBoost && Object.keys(prev.faqBoost).length > 0;
  return { generated_at: new Date().toISOString(), totals: { leads: leads.length, contacted: contacted.length, replied: replied.length, meetings: meetings.length, interested: interested.length, opted_out: optedOut.length }, reply_rate_pct: pct(replied.length, contacted.length), by_tier: tierRates, by_band: bandRates, by_sector: sectorRates, by_variant: variantRates, faq_boost_proposed: faqBoost, history, auto_revert_recommended: !!autoReverted, proposals };
}

export function renderReport(a) {
  const rows = (arr, cols) => arr.map(r => `| ${cols.map(c => r[c]).join(' | ')} |`).join('\n');
  return [
    `# AgentOps — learning report ${a.generated_at.slice(0, 10)}`,
    `> From ${a.totals.leads} leads / ${a.totals.contacted} contacted. **Nothing below is applied unless you run \`learn --apply\`** (Channel 1 only: FAQ ranking, capped +3, \`learn --revert\` to undo). Proposals are PROPOSED, not approved. Guard rules, window, caps, roster and this document are NOT learnable.`,
    '',
    `## Headline`,
    `- Contacted ${a.totals.contacted} · replied ${a.totals.replied} (${a.reply_rate_pct}%) · meetings ${a.totals.meetings} · positive-ish ${a.totals.interested} · opt-outs ${a.totals.opted_out}`,
    '',
    `## By tier`, '| tier | contacted | replied | % |', '|---|---|---|---|', rows(a.by_tier, ['tier', 'contacted', 'replied', 'rate']), '',
    `## By ICP band`, '| band | contacted | replied | % |', '|---|---|---|---|', rows(a.by_band, ['band', 'contacted', 'replied', 'rate']), '',
    `## By sector`, '| sector | contacted | replied | % |', '|---|---|---|---|', rows(a.by_sector, ['sector', 'contacted', 'replied', 'rate']), '',
    `## By subject variant`, '| variant | contacted | replied | % |', '|---|---|---|---|', rows(a.by_variant, ['variant', 'contacted', 'replied', 'rate']), '',
    `## Proposals (status: PROPOSED — founder decides)`,
    ...a.proposals.flatMap(p => [`### Channel ${p.channel} — ${p.status}`, `- Observed: ${p.observed}`, `- Suggested: ${p.suggested}`, `- Why: ${p.why}`, `- Risks: ${p.risks}`, `- Test: ${p.test}`, `- Undo: ${p.undo}`, `- Evidence: \`${JSON.stringify(p.evidence)}\``, '']),
    a.auto_revert_recommended ? '## ⚠ Auto-revert recommended\nTwo consecutive declines after the last applied Channel-1 change — run `learn --revert`.\n' : '',
  ].join('\n');
}

export function learn({ apply = false, revert = false } = {}) {
  if (revert) { try { fs.unlinkSync(learningPath()); } catch {} logEvent({ kind: 'learn.reverted' }); return { reverted: true }; }
  const a = analyze();
  if (a.auto_revert_recommended) { try { fs.unlinkSync(learningPath()); } catch {} logEvent({ kind: 'learn.auto_reverted' }); a.faq_boost_proposed = {}; }
  const md = renderReport(a);
  const file = path.join(config.root, 'agent-ops', 'logs', `learning-${Date.now()}.md`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, md);
  logEvent({ kind: 'learn.ran', file, apply, contacted: a.totals.contacted, replied: a.totals.replied });
  if (apply) {
    const payload = { generated_at: a.generated_at, faqBoost: a.faq_boost_proposed, stats: a.totals, history: a.history };
    assertChannel1Scope(payload); // hard refusal on anything beyond Channel 1
    fs.writeFileSync(learningPath(), JSON.stringify(payload, null, 2));
    logEvent({ kind: 'learn.applied', file: learningPath(), note: 'channel-1 only: FAQ boost' });
  }
  return { analysis: a, report: file, applied: apply };
}
