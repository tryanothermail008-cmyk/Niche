# Nigeria TaxOps Recovery — Target List Method & Verified Seed (2026-12-06)

**What this is:** a lawful, source-attributed seed of real Nigerian companies that fit the Tax Ops Recovery thesis (2026 e-invoicing / Tax ID / VAT-WHT recovery), plus the expansion method to reach 120 named targets using your CAC-furnished data or partner referrals.
**What this is not:** a list of personally verified contacts. No personal email addresses or direct phone numbers are published here. All outreach addresses in the CSV are **published role inboxes** (info@, enquiries@, contact pages) verified 2026-12-06 via company sites or NGX disclosures; treat them as gatekeepers, not personal assistants. No contacts were invented.

## Enforcement factsheet (drives urgency & qualification)

- Rev360 launched **30 Apr 2026**, replacing TaxPro Max; all legacy data migrated; taxpayer must verify registered email.
- **Tax ID framework** live **18 May 2026** (NTAA ss.6–8) — company Tax ID generated from CAC RC number; unified ID across NRS/CAC/identity agencies.
- **E-invoicing / MBS:** large taxpayers **₦5bn+ turnover** — live **Nov 2025**, compliance window closed **30 Jun 2026**, enforcement from **1 Jul 2026**, with a further NRS 31-Jul-2026 onboarding warning for large taxpayers (OALP Substack, Jul 2026). Medium (₦1bn–₦5bn) — live 1 Jul 2026, enforcement **Jan–Mar 2027**. Emerging (<₦1bn) — go-live **Jul 2027**, enforcement **Jan 2028**.
- Penalties: **NTAA s.103** — ₦1,000,000 for first day of failure to permit NRS technology deployment (30-day notice) + ₦10,000 each subsequent day. **NTAA s.104** — ₦200,000 + **100% of tax due** + interest at MPR. Buyers with non-MBS invoices risk losing input VAT credits (NTA s.156).
- NRS 2026 revenue target **₦40.71trn** (2025 actual ₦28.3trn, +44%) — aggressive fieldwork is rational on their side.
- Sources: TEMPLARS Tax Digest July 2026 (mondaq); Rev360 Law & Policy (SOW, sowprofessional.com); OALP Substack (Jul 2026); Tribune Online (Kano townhall, Sep 2026); BusinessDay (Sep 2026). Treat as directional, verify per engagement.

## How to read the files

| File | Rows | Import now? |
|---|---|---|
| `agent-ops/data/targets-verified-public.csv` | 23 (15 direct clients + 8 professional-services partner/channel) | Yes. **21 of 23 now carry published, role-based inboxes (public websites / NGX-filings-linked pages, verified 2026-12-06 — see `email_source`). 2 rows (Ikeja Hotels, Forvis Mazars) have no published address — they park at `needs_contact` and the outbox will not send to an empty address.** |
| `agent-ops/data/targets-watchlist.csv` | 34 | **No** — needs verification (CAC pull / enrichment) before import |
| `agent-ops/data/targets-import.csv` | (built) | Build via merge tool from your CAC/hand lists |
| `agent-ops/data/sample-leads.csv` | 7 fictional | Demo only |

`verification_status`: `verified_audited` (audited AFS) > `verified_press` / `verified_press_unaudited` (unaudited results / press) > `verified_press_size` / `verified_press_mention` (firm exists; turnover not disclosed) > `estimate_*` (labelled industry estimates) > `needs_verification` (watchlist).
`website` left blank where the domain was not observed in sources — the enrichment agent will fill it politely or a human adds it. **Never substitute a guessed domain.**

## Verified seed (FY2025 unless stated; ₦, rounded; all source-attributed)

### Direct clients — 15
| Company | Turnover | FY | Sector | Source |
|---|---|---|---|---|
| Transcorp Hotels Plc | 97.04bn | 2025 | hospitality | company PR 2026-01-30; guardian.ng |
| Fidson Healthcare Plc | 84.2bn (FY24, +59%) | 2024 | healthcare | carecityonline 2026-10-14 |
| NAHCO Plc | 65.82bn | 2025 | logistics (aviation) | signed AFS via nahcoaviance.com / NGX doclib |
| CWG Plc | 65.66bn | 2025 | ICT | businessday 2026-02-04 (unaudited) |
| Hygeia HMO | ~97.4bn est ($70m) | est | healthcare (HMO) | carecityonline 2026-10-14 (estimate) |
| Skyway Aviation Handling (SAHCO) Plc | 44.46bn | 2025 | logistics (aviation) | africanfinancials AFS; businessday 2026-02-24 |
| Livestock Feeds Plc | 41.6bn (FY24, +104%) | 2024 | manufacturing | african-markets 2025-03-17 |
| Red Star Express Plc | 23.49bn | FY Mar-2026 | logistics | Business Post 2026-09; cargolinked 2026-10-11 |
| Caverton Offshore Support Group Plc | 24.10bn | 2025 | oil_gas_services | NGX doclib FY2025 AFS |
| Ikeja Hotels Plc | 25.8bn (unaudited) | 2025 | hospitality | hallmarknews 2026-02-09 |
| eTranzact International Plc | 29.82bn | 2025 | ICT | businessday 2026-02-16 |
| Chams Holding Company Plc | 17.5bn | 2025 | ICT | businessday 2026-02-16 |
| ABC Transport Plc | 16.3bn (unaudited) | 2025 | logistics | cargolinked 2026-10-11 |
| FTN Cocoa Processors Plc | 5.65bn (+310%) | 2025 | agriculture | nairametrics 2026-04-04 / thisdaylive 2026-10-16 |
| Reddington Healthcare Group | ~59.9bn est ($43.1m) | est | healthcare | ZoomInfo (estimate) |

### Professional services (channel + potential clients; excluded from small-company relief) — 8
SIAO Partners (Abiodun Ariyibi, MP; Ikoyi) · Kreston Pedabo (Ajibade Fashina, MP) · PKF Nigeria (Tajudeen A. Akande, MP) · Baker Tilly Nigeria (Oluwole O. Ogundeji, SP/NB) · Grant Thornton Nigeria · BDO Nigeria · Forvis Mazars Nigeria · Russell Bedford JKLC (moneycentral.com.ng 2026-01-10 profile).
Pain hypothesis for all PS rows: `excluded_from_small_co_relief;quarterly_audits` (professional-service firms are **excluded** from the ₦100m small-company CIT/VAT relief by law — forced buyers).

## Watchlist (named, sourced, needs verification) — 34
See `targets-watchlist.csv`. Highlights: Emzor, May & Baker, Lagoon/Iwosan, Evercare, Duchess, Euracare, First Surat, Primus (Abuja), Reliance HMO, Avon HMO, Unilever, Cadbury, PZ Cussons Nigeria, Nascon (FTSE small-cap; capex ₦2.29→23.7bn), Vitafoam, Presco, Okomu, Julius Berger, Honeywell, Champion Breweries, C&I Leasing (attribution ambiguous), GIG Logistics, Haul247, Radisson Blu Anchorage, Protea, Golden Tulip, Novotel Ekulo, Ellah Lakes, Chellarams, John Holt, SCOA, Gerawa Group (Kano), Aspira Nigeria (Kano).

## The path to 120 (no invented names)

**Verified core = 23. To reach 120 you need ~97 more — all from lawful sources you already control:**

1. **CAC-furnished list** (buy once, or partners get it): export active, non-null TIN, VAT-registered companies in target sectors with filed financials ≥₦1bn turnover. Deduplicate by RC number. Strengths: unregistered/unverified avoided; RC is the Rev360/Tax ID key.
2. **Partner distribution list**: your 8 professional-services rows are *channel*, not just clients — fee-share or co-deliver. One MBS/SI (Access Point Provider) partnership (respect their rules; no poaching) multiplies reach faster than cold email.
3. **Public-signal expansion** (qualitative, manual): NRS townhall attendees/quotees, Rev360 migration press, CAC enforcement notices, NGX doclib filings for listed firms with stale reporting.
4. Suggested quotas for the ~97 (fill from CAC/partner lists):
   - manufacturing/FMCG & distribution: 25 · logistics/haulage & 3PL: 15 · healthcare & HMO: 15 · hospitality: 10 · oil & gas services / energy: 10 · ICT/software & services: 10 · professional services (direct): 10 · agriculture/trading: 5 · construction/real estate: 5
5. Enrich → import → score → draft (human-approved):
   ```bash
   node agent-ops/scripts/merge-targets.mjs agent-ops/data/targets-verified-public.csv cac-export.csv \
     --out agent-ops/data/targets-import.csv --min-turnover 1000000000
   node agent-ops/src/cli.mjs import agent-ops/data/targets-import.csv
   node agent-ops/src/cli.mjs research --web     # polite homepage fetches only
   node agent-ops/src/cli.mjs score
   node agent-ops/src/cli.mjs draft --limit 25   # approval-gated; needs verified emails
   ```
6. **NDPA 2023**: CAC/partner data enters on a written legitimate-interest or contractual basis; engagement letters name you as processor; retention = programme life + 6 years; deletion on mandate end; DPA signed before any client data moves.

## Sequencing (14-day motion)

Day 1–2: merge CAC export → score → tier-1 call list (target ≥20 accounts). Day 3–5: partner outreach to the 8 PS firms (proposal: we automate MBS validation for your mid-cap clients; you keep the sign-off; you get 10–15% of sprint value for warm intros). Day 6–10: book diagnostics. Day 11–14: close 2 diagnostics; convert 1 to sprint.

## Hard caveats

- All private-company figures here are estimates or self-disclosures; audited status varies (see `verification_status`). Re-verify before quoting numbers to a prospect.
- `pain_signals` in the CSV are **hypotheses from sector norms**, never claims about that company — validate on the first call or via a partner referral.
- High-turnover banks/telcos/cement are deliberately excluded: in-house tax teams; wrong motion; enormous cycles.
- No outbound without approved drafts; the pipeline routes everything to `needs_contact` until a deliverable address exists.
