// Client onboarding pack generator.
// Usage: node agent-ops/src/cli.mjs onboard <leadId|company-substring> [--out <file>]
// Produces logs/onboarding-<slug>-<date>.md — a personalised, ready-to-send
// welcome pack: engagement outline, data we need, access method, NDPA/DPA,
// timeline, escalation. It is a DRAFT for human review — always read it
// before sending; nothing here is legal or tax advice to the client.
import fs from 'node:fs'; import path from 'node:path';
import { config } from '../config.mjs';
import { loadLeads, logEvent } from '../store.mjs';

const slugify = (s) => String(s || 'lead').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'lead';
const money = (n) => (Number.isFinite(Number(n)) && Number(n) > 0 ? '₦' + Number(n).toLocaleString('en-NG') : '[to confirm]');
const firstName = (lead) => (lead.contact_name || '').trim().split(/\s+/)[0] || 'there';

export function buildOnboardingPack(lead, { now = new Date() } = {}) {
  const date = now.toISOString().slice(0, 10);
  const company = lead.company || '[company]';
  const turnover = money(lead.turnover_ngn);
  const volume = Number(lead.invoice_volume_monthly) > 0 ? `≈${Number(lead.invoice_volume_monthly).toLocaleString('en-NG')} invoices/month` : '[to confirm]';
  const pains = (lead.pain_signals || []).map(p => `- ${String(p).replace(/_/g, ' ')}`).join('\n') || '- [to confirm in kickoff]';
  return `# Welcome to Tax Ops Recovery — ${company}
**Prepared by ${config.companyName} · ${date} · Draft for ${config.senderName} to review and personalise before sending**

Dear ${firstName(lead)},

Thank you for agreeing to explore the one-page exposure audit. This short pack explains exactly what happens next, what we need from you, and how your data is handled. It takes 45 minutes of your team's time to collect everything below.

---

## 1) What we believe is broken (from your profile — confirm in kickoff)
- Sector: ${lead.sector || '[to confirm]'} · Turnover: ${turnover} · Invoice volume: ${volume} · Location: ${lead.location || '[to confirm]'}
- Stated pain signals:
${pains}

## 2) Engagement outline (diagnostic first, always)
1. **Day 0 — kickoff call (45 min).** We walk through your rejection and credit history; you tell us who owns Rev360/MBS internally.
2. **Days 1–5 — data room open (see §4).** You grant read-only access or export files; we do not touch live systems without written approval.
3. **Days 6–10 — one-page exposure & recovery note.** Every failure classified (TIN / field / tariff / rejection reason), ₦ at risk vs ₦ recoverable, workpapers attached. Diagnostic fee: ₦1.5m–₦5m depending on scope and entity count.
4. **Review call (30 min).** You decide: (a) stop — you keep the audit note; (b) 60–90-day remediation sprint (₦15m–₦50m, fixed scope in the engagement letter); (c) managed TaxOps retainer (₦2m–₦8m/month per group of entities).
5. **Recovery economics.** VAT/WHT credits actually recovered: 15–30% success fee, capped in the engagement letter. No recovery, no fee on that component.
- No outcome is guaranteed; NRS has final say on assessments, penalties and refunds. We document everything so your appointed auditors can verify our work.

## 3) How we handle your data (NDPA 2023)
- ITECH GROUPS NIGERIA processes as **data processor**; ${company} remains **data controller**. A signed DPA precedes any data room opening.
- Access is read-only, named individuals, logged, and revoked at mandate end; data is deleted 30 days after termination or on written instruction.
- Personal data of your customers (TINs, invoice counterparties) is minimised, pseudonymised in workpapers where practicable, and never reused or shared for any other client or purpose.
- Breach protocol: we notify you within 72 hours of becoming aware, with facts, scope and remediation — per NDPA and our DPA.

## 4) What we need from you (the complete list)
**Tax & filings**
- [ ] Last 12 months of VAT returns (201 forms) and WHT credit notes / certificates
- [ ] 12 months of MBS/Rev360 rejection reports or emails (all channels)
- [ ] Most recent NRS assessment/query letters, if any
**Payroll & vendor**
- [ ] Customer/vendor TIN master (Excel/CSV export from your ERP)
- [ ] Top 20 customers by invoice volume + their TINs
**Systems access (read-only)**
- [ ] Rev360 / MBS portal: role invite for your named ITECH engagement lead (we designate the account at kickoff — Viewer role only), or
- [ ] ERP export: invoices last 90 days (CSV): invoice no., date, customer name, TIN, amount, VAT, status, rejection reason
**People**
- [ ] Named contact (finance), named sponsor (CFO/FC), named IT/ERP owner
- [ ] Your external auditors' contact details (we copy workpapers to them on request)

## 5) Rules we work to (and will never break)
- Lawful recovery only. We will not misclassify invoices, hide income, or "optimise" anything illegally — and we will tell you if we believe your file has that problem.
- No kickbacks to any official; no side letters; no off-invoice anything.
- Penalties/audit queries/legal disputes/NDPA incidents escalate to a named senior specialist within one working day — never answered by automated systems.
- We never send your data to third parties except specialists bound by the DPA, or authorities where the law requires.

## 6) Timeline at a glance
Day 0 kickoff → Days 1–5 data room → Day 10 exposure note (₦ at risk vs recoverable) → Decision: fix / retain / close. Sprint decision does not oblige you to the retainer; retainer decision does not extend the diagnostic.

## 7) Sign-off
Reply “agreed” to this email to confirm the kickoff slot, and I will send the kickoff invite + DPA for signature. If anything here is wrong for your structure (group companies, regulated subsidiaries, professional-services status), tell me now — scope changes before Day 0 are free.

${config.senderName}\n${config.companyName} · Tax Ops Recovery · WhatsApp +234 810 757 0878\n
---\n*This pack is a draft engagement aid, not legal or tax advice, and not an engagement letter. The executed engagement letter + DPA control in any conflict.*
`;
}

export function onboard(leadQuery, { out } = {}) {
  const leads = loadLeads();
  const q = String(leadQuery || '').toLowerCase();
  const lead = leads.find(l => l.id === q) || leads.find(l => (l.company || '').toLowerCase().includes(q) || (l.domain || '').toLowerCase().includes(q));
  if (!lead) return { ok: false, error: `No lead matches "${leadQuery}". Use: outbox/report output for IDs, e.g. node agent-ops/src/cli.mjs report` };
  const md = buildOnboardingPack(lead);
  const file = out ? path.resolve(out) : path.join(config.root, 'agent-ops', 'logs', `onboarding-${slugify(lead.company)}-${Date.now()}.md`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, md);
  logEvent({ kind: 'onboard.pack_built', lead: lead.company, file });
  return { ok: true, file, lead: lead.company };
}
