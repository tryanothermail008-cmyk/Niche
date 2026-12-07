# PRD — SUPERSEDED — do not rely on this document
**Superseded 2026-12-06 by `docs/PRD-taxops-agentops.md` (the founder-supplied instrument of record). This file is retained for history only. Nothing below this banner is current.**

---

# PRD — TaxOps Recovery & AgentOps (historical v0.1)
**Product Requirements Document · ITECH GROUPS NIGERIA · Tax Ops Recovery**
**Status: Draft v0.1 for founder review · 2026-12-06 · Owner: Olabode Ilesanmi, Founder**
**Companion docs:** `docs/agents.md` (agent inventory) · `docs/email-setup.md` (mail infrastructure) · `knowledge/faq.md` (playbook) · `docs/taxops-target-list.md` (FY2025 factsheet & target list, in repo wiki) · public funnel: `itech-nrs-exposure-check.vercel.app`

> Honesty header: nothing in this document is traction. As of 2026-12-06 the system has **0 sends, 0 replies, 0 interviews (of the 20-interview validation bar) and 0 paid pilots**. The machine is built; the market has not answered yet. Every metric below marked TARGET is a goal, not a result.

---

## 1. The problem

**The market problem (Nigeria, 2026–2028).** The NTAA 2025 regime and NRS Rev360/MBS e-invoicing are now live for large taxpayers (enforcement since 1 Jul 2026) and bite the ₦1–5bn medium cohort in **Jan–Mar 2027**. Invoices die at the gate on TIN/field mismatches; input VAT/WHT credits sit unclaimed; s.103/s.104 penalties (₦1m first-day + ₦10k/day; ₦200k + 100% of tax due + MPR interest) and NTA s.156 input-VAT denial turn bookkeeping failures into cash losses. Nigerian mid-caps (₦500m–₦20bn turnover; priority ₦1–5bn) are mostly **unprepared and unhaired**: thin finance teams, auditors who sign rather than fix, no headroom to learn Rev360. Professional-services firms are explicitly excluded from the small-company relief — there is no "too small to bother" carve-out for them.

**The operational problem (ours).** We are a founder-led boutique. Doing this by hand — researching targets, writing personalised cold email, following up, triaging replies, drafting answers, building proposals — is 10–15 hours of selling work per week that does not exist; meanwhile delivery itself is the bottleneck. Manual outbound at the scale the window requires (hundreds of conversations before Jan 2027) is impossible for one person with a day job.

**What this product is.** Two halves of one machine:
1. **The funnel** (shipped): the 60-second exposure check + penalty calculator + WhatsApp booking, on a fast static site with cookie-less analytics and an NDPA-compliant privacy notice.
2. **The outbound engine — AgentOps** (built, not yet switched on): an approval-gated, capped, kill-switchable set of agents that finds prospective clients, drafts personalised outreach, follows up, triages replies, answers from a guarded playbook, escalates what is human-grade, and learns from outcomes — so the founder spends time only on qualified conversations.

## 2. What the agents are trying to solve

**Primary job:** convert lawful public information about a company into a *human-approved, lawful, personalised* conversation that ends in a diagnostic engagement — at a cost of minutes per lead, not hours.

**Secondary jobs:** (a) never miss or stall a reply (the #1 founder failure mode); (b) answer the 80% of questions answerable from the playbook, escalating the 20% that aren't; (c) remember what worked and feed it back into copy and triage (the learning loop); (d) compress the yes → onboarding gap (onboarding packs); (e) keep every send inside NDPA/spam/deliverability law and inside the founder's own guardrails.

**Explicit non-goals (this version):** no autonomous sending without the founder; no scraping of private data; no purchased lists; no client data in third-party tools without a DPA; no legal/tax advice given by agents; no SaaS/multi-tenant dashboard; no scale before validation.

## 3. Users

- **Operator (primary user):** Olabode Ilesanmi — founder, sales, and delivery lead. Uses the CLI + local ops console; approves every send; owns relationships.
- **Buyer:** Finance/Tax lead (CFO, Financial Controller, Head of Tax) at a ₦500m–₦20bn mid-cap — usually not the CEO; responds to exposure maths, not to hype.
- **Blockers/influencers:** external auditor, CEO/board (fees), occasionally the holding company CFO (groups).
- **Reviewer/specialist:** senior tax consultant on escalation triggers (penalties, assessments, disputes, NDPA incidents) — never an agent.
- **Partner (channel):** accounting/tax firms who co-sell or white-label (8 of 23 verified targets are professional-services channel, not direct clients).

## 4. How it solves it — the pipeline

```
 public data ──► IMPORT (CSV/verified list) ──► ENRICH (published role inbox only; robots-aware)
   ──► RESEARCH (dossier: sector, turnover, pains, assumptions labelled)
   ──► SCORE (deterministic ICP 0–100, tier, reasons shown)
   ──► DRAFT (template-first; optional guarded local/hosted LLM rewrite; A/B subject variant tagged)
   ──► APPROVE (human, always; or capped autopilot — off by default)
   ──► SEND (SMTP; DRY_RUN gate, cap, kill switch, Mon–Fri 07:30–17:30 WAT window)
   ──► TRIAGE (reply classification; opt-outs → absolute do-not-contact)
   ──► ANSWER (FAQ playbook / demo-on-request / meeting times; escalations → human)
   ──► CONVERT (meeting → diagnostic proposal → signed engagement)
   ──► ONBOARD (generated pack: NDPA posture, data checklist, timeline)
   ──► DELIVER (audit → sprint → retainer — humans do this; agents do not)
   ──► LEARN (each outcome logged → by-tier/band/sector/variant rates → proposals)
```

**Design invariants:** every outbound artifact is human-reviewable; every automated step is reversible; every claim the system makes about the client is either from a labelled assumption or from a named source; nothing crosses the "advice" line; opt-outs outrank everything.

## 5. Success metrics & gates

**Gate 0 — infrastructure (blocks everything):** SPF/DKIM/DMARC passing for the sending domain; business-mailbox or Mailu SMTP wired; `DRY_RUN` understood; 21 pending drafts reviewed & approved; first batch of ≤20 sends Mon–Fri morning.

**Gate 1 — validation (the only metric that matters before Jan 2027):** ≥20 founder-led interviews · ≥1 paid diagnostic pilot. Success for the agents is defined as *conversations produced*, not emails sent.

**Targets (first 60 days post-Gate-0):** initial 21-draft batch → ≥3 replies, ≥2 meetings; reply rate ≥10%; bounce <5%; unsubscribe <5%; time-to-first-response <4 business hours; 1 diagnostic signed (target ₦1.5–5m).

**Targets (months 2–6):** ≥20 interviews; ≥2 diagnostics delivered; ≥1 sprint proposed; case study published (with client consent); reply rate trending ≥12–15% after 2+ learning cycles; ≥1 partner/referral deal.

**Targets (months 6–18):** $1M/yr run-rate ≈ working planning figure ~₦1.39bn; 4–8 retainers (₦2–8m/month) + ≥1 sprint/quarter + success fees; referral share ≥30% of pipeline. (TARGET — unproven; see §10.)

**Anti-metrics (we deliberately do not optimise):** raw send volume; open rate (pixel-based tracking is off); number of agents; dashboard visits. Optimising those produces spam and delusion.

## 6. Requirements

### 6.1 Functional (per stage, with acceptance criteria)
- **Import/Enrich:** import verified CSVs only (`targets-verified-public.csv`; watchlist excluded until human-verified). A/C: 100% of emailed drafts go to addresses published on the company's own site (source URL in `email_source`); 0 guessed addresses; robots.txt honoured or skipped with `robots_disallowed` status.
- **Research:** dossier per lead; A/C: 0 fabricated facts (failed fetches recorded, not invented); assumptions labelled.
- **Scoring:** deterministic, reasons shown. A/C: same input → same output; tier thresholds documented; suite green.
- **Draft:** personalised cold email. A/C: 0 invented figures (all numbers from dossier or labelled assumption); banned-content filter clear; opt-out line present; ≤2 links; A/B variant tagged; founder can edit before approve.
- **Approve/Send:** A/C: 0 sends without explicit human action or an explicitly-enabled, capped, kill-switched, in-window autopilot; `approved_dryrun` backlog never auto-sends; every attempt logged (`outbox.sent`, `autopilot.sent`, …); failed sends surface as `autopilot.send_failed`.
- **Triage/Answer:** A/C: opt-out sets do-not-contact within one ingestion cycle; penalty/legal/NDPA triggers → `escalate_human`, never answered by agents; demo requests → FAQ demo answer; answers cite the playbook only.
- **Nurture:** A/C: max 2 follow-ups (day-3, day-8); beyond that, silence is the answer; opt-out absolute.
- **Learn:** A/C: report readable by founder; proposals labelled PROPOSED; `--apply` limited to FAQ re-ranking (capped +3), fully reversible in one command.
- **Onboard/Dashboard:** A/C: pack generated in <1s for a named lead; console serves loopback only, basic-auth if bound otherwise; no secrets or PII leave the machine.

### 6.2 Non-functional
Offline-capable core (no network needed for import/score/draft except optional `--web`); deterministic; every state change logged to JSONL; tests green (`node --test`); deployable funnel on Vercel (static); agent system runs on founder's machine (never on public infra); secrets only in gitignored `.env`.

### 6.3 Safety / compliance / NDPA
Lawful basis (legitimate interest/consent where taken) documented in `/privacy.html`; controller/processor roles stated (clients remain controllers); DPA precedes data-room opening; deletion on mandate end; 72h breach notification commitment; opt-out instant; no personal (non-role) addresses unless published as such; no marketing to opted-out leads, ever; WhatsApp consent microcopy on all CTAs; cookie-less analytics only.

## 7. Architecture (summary)

Three layers, deliberately separate:
1. **Public funnel** — static nginx site on Vercel (`site/`): exposure check, penalty calculator, privacy, 404. CSP, robots, sitemap verified live. Cookie-less analytics (pageviews only on Hobby plan; custom events are Pro-gated).
2. **AgentOps** — local Node ESM (`agent-ops/`): agents (§4), JSON/JSONL store, CLI, guard layer, FAQ playbook, learning hints (`data/learning.json`, optional). Entry points: `cli.mjs`, `dashboard.mjs` (ops console).
3. **Human runtime** — founder + specialist; engagement letter + DPA; the delivery sprint itself (ERP→NRS validation, TIN cleanup, credit reconciliation, audit pack). The agents do sales plumbing — never delivery judgement.

Data flow is one-way by default (read files → derive → write files); nothing leaves the founder's machine except (a) the public funnel, (b) SMTP sends he approved, (c) WhatsApp messages the client initiated.

## 8. Limitations — honest list

**Product/technical:**
1. No web search without an API key; outbound web access limited; discovery is the founder's CAC export or the 23-lead verified seed.
2. Reply handling is file-drop based (no IMAP poller wired); soft bounces invisible without mailbox access or ESP webhooks.
3. Keyword reply classification misroutes (mitigated: every answer needs approval).
4. Template mode is word-perfect but dumb; hosted-LLM rewrites introduce quality variance and need a provider DPA; local open-weight models (e.g. via Ollama, OpenAI-compatible, see docs) trade quality for privacy/cost — 14B-class models help copy, they don't replace judgement.
5. Deterministic scoring has sector/turnover bias; it can rank a wrong-fit lead high; reasons are always shown for a reason.
6. Learning needs ~20+ sends before proposals are meaningful; A/B just started.
7. Penalty calculators and the index are **estimates** — clients who test them against CBN/NRS tables will find approximations; labelled as such everywhere on-site.
8. No multi-tenancy, no client portal, no CRM sync; single-machine operation.
9. Sender reputation does not exist yet; one careless batch can burn the domain for a year.

**Business:**
10. The entire pipeline is a founder singleton — sales, delivery, QA. Throughput ceiling ≈ 3–4 diagnostics concurrent.
11. Urgency is the government's pen, not ours — if enforcement slips again (it has before), the whole "why now" weakens.
12. Two leads parked at `needs_contact` (Forvis Mazars, Ikeja Hotels) — contactability, not interest, is the constraint.
13. The verified list is static (good data, stale dates); expansion needs CAC procurement.

## 9. Risks & mitigations

| Risk | L×I | Mitigation |
|---|---|---|
| Sending from unauthenticated/placeholder config to real companies | M×H | Gate 0 (DNS + real SENDER_EMAIL); 21 drafts reviewed before any flip of DRY_RUN; placeholder audit in every pre-send checklist |
| Domain burned by early bad batch (blacklist, spam-folder) | M×H | Subdomain for outbound; warmup 5→15/day; guard layer; cap 5–10/day; one-click stop honored instantly; no unsubscribes clicked away — recorded |
| NDPA 2023 complaint / data breach of client data | M×H | DPA before data room; read-only access; 30-day deletion; 72h notify; agents never touch client data; local-only ops console; basic auth if networked |
| NRS rules/deadlines change mid-campaign | M×M | Figures labelled directional; playbook updated monthly ("Rules reviewed December 2026"); urgency framed on the *live requirement* (rejections cost VAT now), not only on the deadline |
| Advice liability (agent output treated as tax/legal advice) | M×M | Not legal/tax advice everywhere; guard blocks guarantee language; escalation triggers; engagement letter + DPA disclaimers; specialist for anything past process |
| Credibility damage if clients verify the ₦ maths | M×M | Methodology published on-site; conservative midpoints; "not advice" disclaimers; calculator is a conversation-starter, never a quote |
| Pipeline ICP drift (big brand, wrong wedge) | M×M | Verified-public seed only; watchlist quarantined; ₦1–5bn priority; professional-services wedge because relief carve-out makes the pain sharpest there |
| Competitors (Big-4, local incumbents, taxcalc.ng/OrchidaTax-class lead magnets) outspend on visibility | H×M | Wedge = founder credibility + speed + niche focus; referral engine via 8 channel partners; proof content (one anonymised diagnostic artifact) over reach |
| Open-source email self-host goes wrong (port 25 blocked, IP reputation) | M×M | Use business-mailbox SMTP first (docs/email-setup.md); Mailu/Stalwart only at volume; rDNS/PTR/SPF/DKIM/DMARC mandatory |
| "Autonomous agents" misunderstood by client/regulator | L×H | No autonomous sends; approval trail in logs; privacy notice §8 (no automated decisions); WhatsApp microcopy; answers human-approved |
| Founder builds instead of sells — the validation bar never moves | H×H | This PRD makes interviews the P0 gate; agents exist to buy founder time for conversations; weekly "did I do 5 interviews?" check |
| Success-fee dispute ("we recovered it, you invoice 30%?") | M×M | Definition of "recovered" in the engagement letter; success fee capped; staged on actual credit notes received |

## 10. Monetisation & go-to-market

**The engagement ladder (prices are from the playbook and the public site; factual anchors):**

| Rung | What | Price | Role in the motion |
|---|---|---|---|
| Lead magnet | Exposure check + penalty calculator + one-page audit | Free | Capture WhatsApp conversations; qualify |
| **Diagnostic** | 5–10 day exposure & recovery note (rejection classification, ₦ at risk vs recoverable, workpapers) | **₦1.5–5m** | Foot-in-door; the paid pilot |
| **Sprint** | 60–90 day remediation: pre-validation pipeline, TIN master cleanup, credit reconciliation, audit pack, training | **₦15–50m** | Core delivery revenue |
| **Retainer** | Managed TaxOps: monitoring, resubmission, NRS correspondence, quarterly audit-readiness | **₦2–8m/month/group** | The annuities; the moat |
| Success fee | VAT/WHT credits actually recovered, capped, letter-defined | **15–30% capped** | Upside-aligned; dispute-managed |
| Small firms (<₦100m) | Template pack/toolkit, no custom work | Low/no fee | Goodwill; not target |

**The $1M/yr arithmetic (planning model, not a forecast):** at a working ~₦1.39bn annual target, a plausible mix is ~2 sprints/year (₦40m avg), 6 retainers (₦5m/month avg ≈ ₦360m/yr), 50 diagnostics (₦2.5m avg ≈ ₦125m), and success fees (₦100–400m depending on recoveries). That sums to ₦625m–₦925m — meaning the $1M figure requires either larger retainers (group mandates), more sprints, or materially successful success fees. **The model is only proven by executing it** — which is why Gate 1 (20 interviews + 1 pilot) stands in front of everything, including any hire, any office, any productisation.

**GTM sequence:** (1) founder-led outbound to 23 verified targets (agents draft, founder approves); (2) direct WhatsApp/LinkedIn founder outreach from the same dossier — the agents make each founder touch richer, not fewer; (3) partner channel (8 professional-services contacts — white-label desk or referral fee); (4) one public artifact (anonymised redacted one-page audit) as proof; (5) events: NRS/Rev360 webinars with partner firms; (6) local press/compliance commentary when NRS publishes enforcement numbers.

**What we will not monetise yet:** the agent system itself, lead data, "AI tax" SaaS, subscriptions, template shops. Credibility in a trust niche compounds; hype is spent.

**Expansion (only after validation):** white-label AgentOps for partner firms (per-seat or revenue-share); template pack for <₦500m firms; group-level retainers (multiple entities, one mandate); cross-sell: audit defense after diagnostic.

## 11. Rollout — phases, owners, kill criteria

**Phase 0 — Fire the starting gun (this week):** finish SMTP + DNS; review + approve the 21 drafts; send weekday-morning batch 1 (≤10); instrument replies; publish nothing new. *Kill criterion:* if DNS/warmup can't be verified → do NOT send; fix first.

**Phase 1 — Validation (weeks 1–8):** ≥20 interviews; ≥1 paid diagnostic (₦1.5–5m, fixed scope, defined start/end, named senior owner); daily ingest of replies; twice-weekly learning review; update FAQ with every real objection heard. *Kill criterion:* <3 replies and <1 meeting from 21 sends → do not send more; revise ICP/copy, or stop and re-diagnose. (That fork is honest: the machine only earns more volume by earning trust.)

**Phase 2 — Delivery proof (months 2–4):** run diagnostic(s) to completion; produce the redacted case study; collect one testimonial; pilot sprint offer to the 1–2 warmest accounts; target 1 signed sprint.

**Phase 3 — Repeatability (months 4–12):** retainer #1; referral asks (every happy diagnostic → 2 introductions); partner desk pilot; founder time rebalanced to delivery; consider a first delivery hire only when retainer #2 signed.

**Phase 4 — $1M or rethink (months 12–18):** hit run-rate or honestly reprice/narrow (e.g., professional-services wedge only, or states beyond Lagos). Either outcome is a decision, not a drift.

## 12. Open questions for the founder (blocking, in order)

1. **Send go-live:** SMTP/mailbox or self-host? Which domain/subdomain? Confirmed SPF/DKIM/DMARC? Which `SENDER_EMAIL`?
2. **Scope of batch 1:** all 21, or the 15 direct targets first (8 channel partners second)?
3. **Learning loop:** `learn --apply` after the first 20 sends — yes/no?
4. **Delivery capacity:** diagnostic delivery dates you can actually hold (this determines what we promise in follow-ups)?
5. **Pricing posture:** hold ₦1.5–5m for diagnostics, or already ₦2.5–5m given the window pressure?
6. **Partner desk:** approach the 8 channel firms with white-label terms now, or after pilot #1 converts?
7. **Public artifact:** which redacted diagnostic (after delivery) can we publish as proof?

## 13. Acceptance of this PRD

If you sign off below, the instrument of record changes: the agents exist to serve **Gate 1**. Any future feature proposal (CRM, portal, multi-tenant, voice, "AI agent autonomy") must clear one question first — *does this produce more of the 20 interviews or the first pilot?* If not, it waits.

*Founder sign-off (name/date): ____________________________*

---

## Appendix A — Glossary
**NTAA 2025** Nigeria Tax Administration Act 2025. **NTA s.156** input-VAT denial on non-MBS-supplier invoices. **Rev360/MBS** NRS real-time clearance platform (launched 30 Apr 2026). **MBS** Merchant Buyer System. **Rev360** NRS portal replacing TaxPro Max. **s.103 / s.104** NTAA penalty provisions (technology deployment / unfiscalised supplies). **Tax ID** unified identifier (NTAA ss.6–8, from 18 May 2026) replacing TIN. **NDPA 2023** Nigeria Data Protection Act; **NDPC** Commission. **DPA** data processing agreement. **CAC** Corporate Affairs Commission. **ICP** ideal customer profile. **Rol** return on investment. **WAT** West Africa Time. **A/C** acceptance criteria. **DRY_RUN** env flag that makes all sending impossible (draft-only mode). **Kill switch** env/file that disables autopilot sends at runtime. **JMAP** modern mail protocol (Stalwart). **Exim/Postfix** mail transfer agents. **DMARC/SPF/DKIM** email-authentication triad.

## Appendix B — Source of truth documents
`README.md` (guardrails, autopilot contract) · `knowledge/faq.md` (playbook, pricing, escalation) · `docs/agents.md` · `docs/email-setup.md` · `docs/taxops-target-list.md` · `data/targets-verified-public.csv` (23 verified, 21 reachable, 2 needs_contact) · `data/targets-watchlist.csv` (34 unverified — quarantined) · `site/` (funnel; live) · `agent-ops/` (agents; local). Public funnel: https://itech-nrs-exposure-check.vercel.app

## Appendix C — What changed in this PRD vs reality (2026-12-06)
Everything described here exists in either the public funnel or the local agent system **as built**: calculator, exposure check, privacy notice, 21-draft queue, approvals, console, learning loop. Everything described as future is marked as such. There are **0 sends, 0 replies, 0 interviews, 0 pilots** — the document is deliberately willing to say so.
