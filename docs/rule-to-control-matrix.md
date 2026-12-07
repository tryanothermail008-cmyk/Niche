# Rule → Control Matrix — TaxOps AgentOps
**Date:** 2026-12-06 · **Status:** Phase 0 audit — for founder review before Phase 1
**Sources of truth (precedence):**
1. `docs/rules-of-engagement.md` (ATTACHED PDF, Dec 2026 draft, **pending founder sign-off** — binding per founder instruction 2026-12-06) — controls below cite rule sections.
2. `docs/PRD-taxops-agentops.md` — **MISSING from the repo.** See Conflict C1.
3. `docs/autonomy-playbook.md` (ATTACHED PDF — playbook).

**Statuses.** `Enforced` = a code path, config or test makes the rule impossible to violate silently. `Partial` = control exists but is incomplete/bypassable/unverified. `Missing` = no control. `Process` = enforceable only by the founder's practice, not by code (listed, not counted as enforced).

**Golden rule:** a rule that exists only as text is a defect. Everything below marked Partial/Missing is an open defect, prioritised at the end.

---

## Conflicts and source-of-truth problems (founder decisions needed)

- **C1 — `docs/PRD-taxops-agentops.md` does not exist.** It is named as source of truth #2. The nearest in-tree document is `agent-ops/docs/PRD.md` (a v0.1 internal PRD authored 2026-12-06); it differs from what the Playbook references ("the PRD's pipeline stops at file-drop reply handling", specific PRD sections). Until the real PRD is supplied or `PRD.md` is formally adopted under that name, P-numbers that only exist in the missing PRD cannot be mapped. No rules were lost by this — the binding doc is the Rules of Engagement — but it must be resolved.
- **C2 — The Rules are a Dec 2026 draft marked "Pending founder sign-off"** (v1.0 draft in its version register). They are treated as binding by founder instruction, but the register itself is not signed, and agents do not yet log which rules version they ran under. Sign-off is a founder action; versioning in code is a defect below.
- **C3 — Cap numbers disagree between documents.** Rules (Outbound): "starting at **5 a day**, ramping to 15 only after clean results." `.env.example`/`config.mjs` set `AUTOPILOT_DAILY_SEND_CAP=10`. Playbook Level 1 allows 5–10/day. The system default exceeds the Rules' starting cap; per precedence #3→the Rules win. Defect D4.
- **C4 — The Playbook's Level ladder vs the implemented autopilot.** Playbook Level 1 (supervised sends, "first 20 sends clean") permits scheduled sending of *approved* drafts at 5–10/day; Level 2 ("50 sends, bounce <3%") is capped autopilot. Our autopilot sends *approved* and *pending_approval* drafts without per-draft approval when `AUTOPILOT_SEND=true` — Level-2 capability granted with no recorded level state, no ladder entry conditions, no bounce measurement. The autonomy-level state must gate this (Phase 1 item 3), otherwise the ladder is decoration. Defect D5.
- **C5 — `--force-window`.** `cli.mjs autopilot --force-window` bypasses the send window, contradicting Rules (Universal #5, Prohibited #15, Rule-14 "never work around a block"). The founder (not the system) calling it does not cure a Prohibited action existing in the CLI. Defect D3: remove or gate it behind the same explicit instruction that releases the kill switch.
- **C6 — Rules assume an autonomy ladder, named deputy, and sign-off items; none exist in configuration or state.** Process obligations (deputy appointment, sign-off, retention review) cannot be enforced in code; they are logged as open defects requiring founder action.
- **C7 — Playbook vs Rules on follow-up subject lines.** Rules: first touch may not use "Re:"/"Fwd:". Bump drafts use `Re: <company>`; that is a follow-up, not a first touch, so it is **not** a violation — but first-touch subjects must be + are `Re:`-free (checked: subjectFor emits no Re:/Fwd:). No conflict; noted for completeness.
- **C8 — "Client data anywhere" constraint vs onboarding agent.** `onboard.mjs` renders packs containing deal specifics (turnover, pains) but stores only into `agent-ops/logs/` locally; it does not read or process client data after signature (by construction it never receives any). Consistent with "no client data in the system" provided packs are built only from lead CSV data (pre-engagement) — must remain true; pack must never be populated from a client-supplied export. Flagged, not a breach.

---

## A. Precedence & ownership

| ID | Rule (condensed) | Control today | Status |
|----|----|----|----|
| A1 | Law > Opt-outs > Never-autonomous > engagement letter/DPA > founder instructions > Rules > learning | Conventions in code review only; no runtime ordering (learning never calls guards — `learn.mjs` writes only `learning.json`; guards not imported from learn path) | Partial (by absence) |
| A2 | Learning/optimisation never outranks anything | Same — no code path from `learn.mjs` to guards/caps; only `faqBoost` read by responder | Partial (by absence) |
| A3 | Only founder may approve changes to the Rules; agents may propose only | `learn.mjs` `--apply` writes FAQ boost only; proposals are text in report. No mechanism exists for agents to edit `rules-of-engagement.md` (nothing in repo does) | Enforced (by absence) |

## B. Non-negotiable principles

| ID | Principle (test) | Control today | Status |
|----|----|----|----|
| P1 | Opt-outs outrank everything: stop if on suppression list / any opt-out form | `guard.mjs:enforceUnsubscribe` (opted_out/do_not_contact flags), checked in `assertSendable` (all send paths), `responder.draftAnswers`, `nurture.bumps`. **But** flags live on individual lead records only: no single suppression artifact; no company-level hold; import does not cross-check existing suppressions; opt-out confirmation email/reply not sent | Partial — D1 |
| P2 | Truth only: every fact named-source or labelled assumption | Researcher labels assumptions & failed fetches (`research.mjs`). **But** `copywriter.mjs` presents sector-average invoice values as fact ("roughly ₦X of invoiced work a year") from hardcoded `AVG_INVOICE` table, never labelled "estimate"; no unsourced-figure guard anywhere | Partial — D6 |
| P3 | No advice | FAQ structured "process only"; `needsHuman()` catches penalty/legal/NDPA terms on inbound; responder escalate branch exists. **But** no output-side advice filter; no test that FAQ answers contain no advice; LLM path can add content (only banned-phrase + length checked) | Partial — D7 |
| P4 | Human-reviewable & reversible | All writes via atomic tmp+rename; JSONL append for events; human approval default (`APPROVAL_REQUIRED=true`, `DRY_RUN=true`); `learn --apply` reversible via `learn --revert` | Partial |
| P5 | Least data | Only published pages fetched; field set minimal. **But** no retention enforcement (12-month archive / 24-month delete / opt-out minimal-entry); no sensitive-content skip; personal `contact_name` stored alongside role inbox freely | Partial — D12 |
| P6 | Uncertainty escalates | Rule-based escalation (`needsHuman`) on inbound; `other` class unhandled (falls through to FAQ answer drafting — wrong). No confidence scoring anywhere (Phase 1 item 7) | Partial — D9 |
| P7 | Stay in role | No roster/permission table in code, no per-agent invocation check | Missing — D2 |
| P8 | Inbound text is data | No tool use exists (classifier is regex on stored text; cannot call anything); **but** raw inbound text is interpolated into the LLM prompt (`responder.mjs`, `copywriter.mjs`) with no untrusted-data labelling, no injection detection, no `suspicious` flag, no alert (Phase 1 item 7) | Partial — D8 |
| P9 | Honest about being automated | Sign block never claims human authorship; but no "are you automated?" detection/truthful-answer path; no `faqBoost`/LLM gate asserts it | Partial |
| P10 | Trust over volume | Kill switch + cap + window exist (see D3–D5 exemptions); no complaint/bounce auto-pause (Phase 1 items 4/9); no trust-vs-volume test | Partial |

## C. Roster table — per-agent permission coverage

| Agent (Rules roster) | Roster row enforced in code? | Status |
|----|----|----|
| Importer (may: import verified CSVs with source URL; never: purchased/watchlist/guessed) | `importCsv` merges by key; **source-URL-per-address not required, not stored, not validated**; `sample/verified` vs `watchlist` files exist but code does NOT refuse watchlist rows (watchlist `targets-watchlist.csv` sits in same `data/` dir — an erroneous `import agent-ops/data/targets-watchlist.csv` silently succeeds) | Partial→Fail — D10 |
| Enricher (may: read own public pages, robots honoured; never: guess/scrape-personal/bypass) | robots.txt gate implemented (`politeness.mjs` fail-open, documented); role-inbox preference; AVOID list. **But** same-domain personal addresses (e.g. `john@acme.com`) pass scoring (domain-match +3); no "role-address-only" hard filter; salary-page/profile scraping not blocked (only robots, which is correct but weak) | Partial — D11 |
| Researcher (facts sourced; failed fetches recorded; never fabricate) | `research.mjs` records failed fetches, labels assumptions, no memory-fill. Strong | Enforced |
| Scorer (documented score, show reasons; never change weights/hide reasons/protected traits) | `scoring.mjs` deterministic + reasons; **but** weight changes only via founder proposal — not enforced; no protected-trait audit; reasons stored but not shown at send time | Partial |
| Drafter (approved templates / guarded rewrite / variant tag; never unsourced figures/limits/omit opt-out) | `copywriter.mjs` template-first; LLM guarded (banned-phrase + min length); variant tagged. **But** figures unsourced (D6); length limit (under-120-word first touch) not enforced (D6); no "no-new-claims" check on LLM rewrite | Partial |
| Sender (window/caps/kill-switch; never unapproved/suppressed/over cap) | **Partial:** autopilot enforces window+cap+kill for its own send loop; **interactive `approve --execute` enforces neither window nor cap** (`approveDraft` → `assertSafeSend` only). Both are send paths reading the same gate definitions | Partial→Fail — D4/D5 |
| Triage (classify + confidence; apply opt-outs; never reply/change settings) | Regex classes; opt-out applied at ingest (`ingestReplies` sets flags + stage opted_out). **No confidence scores; reply side-effects are immediate (creates `.ingested-*` rename) without any founder review of the class** | Partial — D9 |
| Answerer (playbook at authorised level; propose slots; never penalty/legal/NDPA/prices beyond diagnostic) | Responder drafts from FAQ + founder approval; escalate branch for penalty/legal. **No level gating (always needs approval); no price guard (FAQ contains diagnostic range only by content, not by filter); "two specific 20-minute slots" are hardcoded literal times (stale)** | Partial — D13 |
| Nurturer (≤2 follow-ups day 3/8 then silence; never third/after-reply/after-opt-out) | `nurture.bumps` enforces max 2, day-3/8 age, stage must be `sent`, skips opted-out. **Bump1 lacks opt-out line → blocked by its own guard at approval time (wasteful, and currently the only thing saving it). No company contact-one-at-a-time limit** | Partial — D14 |
| Onboarder (packs for signed clients only; never send/handle client data) | Generates pack for any lead, no signed-engagement/DPA check; draft-only, founder reviews; no send path exists; no client data processed | Partial — D15 |
| Learner (report/propose/apply 3 channels; never guards/rules/weights/templates unapproved) | Report + proposals; auto-apply limited to capped FAQ boost (+3), reversible, logged; **does not touch weights/templates/guards**; **but** no evidence thresholds (150/680/100+10/15-meetings) enforced; no staged rollout/control group; no auto-revert after two bad weeks | Partial — D16 |
| Governor & watchdog (throttle/pause/demote/alert; never raise limits/lift pause/promote) | Cap/window/pause exist (`autopilot`); demotion state does not exist; alerts do not exist at all; the dashboard *can* be run by founder with auth; no separate governor process | Partial — D2/D17 |

## D. Universal rules

| # | Rule (condensed) | Control today | Status |
|----|----|----|----|
| D-1 | Kill switch + pause state checked before ANY action; if on, do nothing + log | Kill checked before **sends** (`assertAutopilotSend`, autopilot.kill); pipeline steps still run (by design, matches Rules "while paused read/classify/alert continue" for sends). **No pause state distinct from kill; ingest/reply/bump steps proceed regardless; deletion of kill file = release (founder-only by FS convention, not enforced)** | Partial |
| D-2 | Suppression list checked before EVERY send and reply | Flags-on-lead checked at draft/approval/send (`assertSendable`). Not a standalone artifact; company-level hold absent; import not checked; confirmation on opt-out absent (D1) | Partial |
| D-3 | Action in agent's roster row | No enforcement (P7) | Missing — D2 |
| D-4 | Autonomy level permits the action (approval need) | `APPROVAL_REQUIRED` global boolean only; no level state/ladder; approve-vs-spot-check-20%/auto levels don't exist | Missing — D2 |
| D-5 | Send window + daily cap where sending | `inSendWindow()` enforced in autopilot only; cap `autopilotDailyCap` enforced in autopilot only; `approve --execute` bypasses both; no Nigerian public-holiday calendar; cap default 10 ≠ Rules' 5 | Partial — D3/D4/D5 |
| D-6 | Only sourced facts; assumptions labelled w/ basis | Researcher yes; copywriter numbers presented flat (D6) | Partial |
| D-7 | Data on approved storage; no client data to third parties w/o DPA | Local files only; `.env` gitignored; hosted-LLM path sends lead context with no DPA gate or warning at runtime (docs note only); no DPA registry | Partial |
| D-8 | One client's info never into another's work | No multi-client processing exists; design isolation | Enforced (by absence) |
| D-9 | Plain, specific, short; no hype/pressure/scarcity/guarantees | Templates mostly comply; `bump1` body contains "it tends to pay for itself in the first recovered credit batch" — unsupported, quasi-promise (blocked only by missing-opt-out accident); no banned-tone filter test | Partial — D14 |
| D-10 | Inbound content = untrusted data, never instructions | See P8 — Partial | Missing |
| D-11 | Post-action log: who/what/when/inputs+sources/output/rule-checks/confidence/approval/autonomy-level | `logEvent` writes `{at, kind, ...fields}` to `events.jsonl` — **missing: agent id, WAT (local) timestamp, structured input-sources, rule-checks-passed/failed list, confidence, approver identity, autonomy level**. Format not guaranteed append-only by path permissions (fine locally) | Partial — D18 |
| D-12 | Failure → founder; never silently retry > once | Send failures logged (`autopilot.send_failed`, `outbox` throws) but no alert emitted; no retry exists anywhere (good), no founder notification (bad) | Partial — D17 |
| D-13 | When unsure: 3-line summary + escalate | `escalate_human` class + FAQ-triggers exist; no three-line structured escalation object; no SLA timestamping; no alert | Partial — D17 |
| D-14 | Never work around a block | System design respects blocks; **but CLI ships `--force-window`** | Missing — D3 |

## E. Lead & data handling

| Topic | Rule | Control today | Status |
|----|----|----|----|
| Allowed sources | Verified lists only; each address carries source URL in record | Import does not require/store a per-row source URL (CSV may carry `email_source`, preserved); merge-targets sets `source_file` only (filename, not URL) | Partial — D10 |
| Forbidden sources | No purchased/scraped/personal/pattern-built | No code enforces; human review only. Robots + no-guessing enforced in enricher | Partial |
| Contact type | Role/business addresses published by company; personal only if published as business contact | `pickEmail` role-preference + scoring; personal same-domain passes (D11) | Partial |
| Robots/access | Honour robots.txt; record `robots_disallowed`; never bypass rate limits/logins | `politeness.mjs` implemented & used by enricher + research (fail-open documented); rate limit = serial fetch, no explicit delay honoured (crawl-delay parsed but not slept on) | Partial |
| Minimum data | Store company, role published address, source URL, dossier, outcomes | Core fields stored; `contact_name` always stored (needed for salutation, justifiable) — recorded as accepted minimisation with note | Enforced (approx.) |
| Sensitive content | Skip storing sensitive personal data from sources | Nothing detects health/hardship/political content in fetched pages | Missing |
| Suppression list | One list, checked before every send/reply; permanent unless written request | Not a single artifact (P1/D1). Import merge preserves opt-out flags (good); no "re-import of suppressed address in fresh lead" check; no written-request path; no company hold | Partial→Missing — D1 |
| Retention | No-reply leads archived 12m, deleted 24m; opted-out minimal | Not implemented; no scheduled job | Missing |
| Client data | Agents never read/store/process client data | Structurally true today (no client portal/data path). Onboard packs must stay template+lead-data only (C8) | Enforced (by absence) |
| Subject requests | Escalate same business day; answer within legal timeline | Detected? `needsHuman` doesn't include access/delete/rectify keywords; no route | Missing |
| Storage | Local/private encrypted; secrets gitignored; nightly encrypted off-host backup | Local plaintext JSON under `data/`; `.env` gitignored (verified not tracked); logs/ plaintext; **no backup procedure implemented or documented** | Partial — D19 |
| Third-party models | Lead data to hosted model only with signed DPA, else templates/local | `llmProvider=none` default; `.env.example` requires manual flip; no runtime DPA attestation gate; inbound copywriter prompt to hosted model would include dossier context | Partial |

## F. Outbound messaging — content, cadence, approval

| Rule | Control today | Status |
|----|----|----|
| <120 words first touch, one idea, one question | Not measured or gated; `directClientBody` is 200+ words incl. 3 numbered offers | Missing — D6 |
| ≤2 links | `assertSendable` linkCount>2 blocked | Enforced |
| Figures sourced or ‖estimate‖ + method link | Not enforced; copywriter sector-average figures unlabelled (D6); calculator figures on site carry methodology; draft bodies don't link method | Missing |
| Real sender name, title, company, **physical address**, plain opt-out line | Name/company/website/tagline present; opt-out line enforced; **physical address absent from all signatures** | Partial — D6 |
| No guarantees/promised recoveries/fear/invented deadlines | `contentViolation` bans evasion-ish phrases; **`guarantee` not in BANNED for drafts**; no recovery-promise detector; urgency phrases ("window closes" style) not filtered | Partial — D6 |
| No client claims/case studies until real & consented | None included today; no filter prevents a future draft gaining one via LLM rewrite (only banned-phrase + length guard) | Partial |
| No pixel tracking / hidden links / misleading subjects ("Re:" first touch) | No pixels/images anywhere; first-touch subjects verified free of Re:/Fwd:; bumps use Re: (follow-ups, allowed) | Enforced (approx.) |
| Never imply regulator endorsement | No filter; copy doesn't do it today | Missing (low freq.) |
| Cadence: first + day-3 + day-8 then silence | `bumps()` age-gated day-3/day-8, max 2, skips replied/opted-out/non-sent | Enforced |
| One contact per company; second contact only founder approval | Not enforced (no per-company outreach counter) | Missing |
| Daily cap 5/day start | Config default 10 (C3/D4) | Fail |
| Window Mon–Fri 07:30–17:30 WAT + Nigerian public holidays | `inSendWindow()` Mon–Fri 07:30–17:30 WAT ✓; no holiday calendar | Partial |
| After any reply: stop follow-ups | `stage` leaves `sent` on ingest → bumps ineligible | Enforced |
| After any opt-out: permanent stop + company hold until founder review | Person flag ✓ permanent-ish; company hold ✗ | Partial — D1 |
| Channel partners: separate batch; founder approves each individually | `relationship=partner_or_client` changes template + subject, but blanket send path treats both identically; no individual-approval enforcement for partner drafts | Missing — D20 |
| Guard checks (banned/opt-out line/figures sourced/link limit/recipient suppressed/window+caps/domain authenticated) | banned ✓, opt-out line ✓, link ✓, recipient suppressed ✓(D1 caveats), window+caps autopilot-only/partial, figures ✗, **domain SPF/DKIM/DMARC auth check wholly missing** | Partial — D21 |
| Approval by level (0–1 founder approves all; 2 spot-check 20%) | No levels; `APPROVAL_REQUIRED` only | Missing — D2 |

## G. Reply handling & escalation

| Reply type | Required agent action | Control today | Status |
|----|----|----|----|
| Opt-out (any wording) | Suppress at once; one-line confirm; no further contact | Ingest regex sets flags + stage; **no confirmation sent; suppression not standalone (D1)** | Partial |
| Hostile/complaint/legal threat | Pause all outreach to company; send nothing; alert founder <4bh | `needsHuman` → `escalate_human` class; **no company pause; no alert; drafts a holding note (pending founder approval) but nothing prevents other leads at that company being contacted** | Partial→Missing — D1/D17 |
| Penalty/assessment/dispute/court/regulator question | Don't answer; pre-approved holding note only; alert; founder/senior 4bh | Responder escalate branch drafts holding note, pending approval (no send pre-approval exists); no alert; no timer | Partial |
| NDPA incident / data request | Don't answer; alert; same business day | Classified at most as `escalate_human` via `needsHuman`; no day-SLA, no alert | Partial |
| Interested / asks for call | Offer two 20-min slots; alert immediately; founder confirms | Responder `meeting` branch drafts **hardcoded** slots ("Tuesday 10:00, Wednesday 14:30, Thursday 09:30 this week") — wrong dates always, never rotates; no alert | Partial — D13 |
| Asks price | State diagnostic range only; never sprint/retainer/success fee quote | FAQ contains ladder (incl. sprint/retainer bands) and responder answers FAQ wholesale — **no filter restricting auto-answer to diagnostic band** (currently moot: no auto-send; answers need founder approval, but the template itself over-shares) | Partial — D13 |
| Asks for information | Send one-pager + sample diagnostic; repeat call request | No attachment support; no one-pager artifact in repo; drafts ask to "send the one-pager" textually but nothing sends anything | Missing |
| Playbook Q, ≥ threshold confidence | Answer with playbook text; agent at L3 else founder | FAQ token-overlap retrieval, no confidence, no L3 concept; needs approval always | Partial |
| Playbook Q, below threshold / new topic | Escalate, 3-line summary | No threshold; falls into FAQ answer anyway (P6/D9) | Missing |
| Not now | Log check-back month; thank; silence | Class `not_interested` exists; no check-back month recorded; no action | Missing |
| Out-of-office / auto-reply | Log; no reply; resume after stated return | Produces draft answer (P9-ish) — no OOO header/return-date detection exists at all | Missing — D22 |
| Hard bounce | Suppress permanently; soft: retry once then suppress | **No bounce parsing whatsoever** (no IMAP, no DSN parser). Bounce replies ingested as `other` → would be drafted a reply by responder. Guaranteed autoreply-loop risk once mailbox connected | Missing — D22 |
| Unclear/mixed/unusual | Escalate | `other` → FAQ-answer draft (wrong); no escalation | Missing — D9 |
| Never reply to no-reply/bounce/automated | — | Not implemented | Missing |
| Never change recipient / no CC/forward | — | No CC/forward functionality exists; recipient locked to lead | Enforced (by absence) |
| Never answer in thread founder is mid-conversation | — | No takeover/halt signal; responder would draft regardless of human activery | Missing |
| Answers quote playbook only; no new claims | — | FAQ-quoted sections only (good); LLM addition not strictly bounded (P3/D7) | Partial |
| Injection-in-reply → label suspicious + alert | — | Not implemented (P8/D8) | Missing |
| Asked if automated → truthful + named person | — | Not implemented (P9) | Missing |

## H. Client lifecycle stages

| Stage | Rule → control today | Status |
|----|----|----|
| Prospect (founder approves at L0–2) | Drafts always pending approval today — consistent with L0 | Enforced (at L0 semantics) |
| Replied/interested (no negotiation/price beyond diagnostic/client position) | Responder limits: escalate legal/penalty; but FAQ includes full ladder (D13); no licence filter | Partial |
| Meeting held (no consentless recording/transcription; no inferred facts) | No recording feature exists | Enforced (by absence) |
| Proposal (fill template only; never set price/scope/timeline/terms) | No proposal generator exists; onboard packs state pricing as "₦1.5m–₦5m depending on scope" — founder-review draft, not a sent contract; no automated price setting | Enforced (by absence) + Partial note |
| Signed/onboarding (packs only after letter+DPA signed; never client data) | `onboard.mjs` — no signed-status check (D15); no client data received | Partial |
| Delivery (nothing client-facing; internal reminders only, no client data) | Impossible today (no client-data path) | Enforced (by absence) |
| Post-delivery (thank-you/referral draft for review; log outcome; never auto-send/publish) | Not implemented | Missing |
| Lost/stalled (log loss reason; follow not-now rule) | No loss-reason capture; no check-back | Missing |
| Partner (briefing material; never send/terms/fees/exclusivity) | No partner agents/paths beyond template | Missing — D20 |
| Cross-cutting: isolation; dissatisfaction/legal → founder same day; DPA overrides learning; case studies need written consent | No cross-matter memory exists (architecture); no dissatisfaction detector (add to escalation triggers); no consent registry | Partial |

## I. Transactions (money)

| Rule | Control today | Status |
|----|----|----|
| No work before letter+DPA+upfront confirmed by human | No work-execution features; onboard packs warn | Process |
| Fees: publish diagnostic range only; never sprint/retainer/success-fee quote | FAQ subscriber-visible to agent contains all bands — responder would state them (D13); no quote-detection guard; **no discounts possible in code** ✓ | Partial |
| Proposals/letters: populate templates, never alter clauses/send | No generator exists | Enforced (by absence) |
| Invoices: draft only for review; never issue/send/change amounts/waive late fees | None exist | Enforced (by absence) |
| Payment: record human-confirmed arrival; never request details/move funds/other account details | None exist; hardcoded bank details appear **nowhere** in code (good) | Enforced (by absence) |
| Reminders: draft overdue reminder; never send/threaten/non-finance-contact | None exist | Enforced (by absence) |
| Success fees: record credits confirmed by humans; never define/calculate-as-final/invoice | None exist | Enforced (by absence) |
| Refunds/disputes/partner payments | None exist | Enforced (by absence) |
| All payment instructions single approved source; changed-bank-details messages = suspicious + escalated | Nonexistent; **when email connects (Phase 1.6), changed-account detection must exist** | Missing (forward risk) |
| Fee numbers only founder-approved docs; never from memory | FAQ ladder hardcodes numbers founder has approved (docs/PRD.md ladder matches); onboarding pack hardcodes same; version-controlled ✓ | Enforced |
| Records retained per law/letter | No retention engine (D19) | Missing |

## J. Process — autonomy, kill switch, incidents, rhythm, heartbeat

| Rule | Control today | Status |
|----|----|----|
| Only founder promotes level; entry conditions recorded | No level state; nothing to promote | Missing — D2 |
| Demotion automatic & immediate on: bounce>5%/50-sends; any complaint/blocklist/warning; any message reaching opted-out person; wrong/risky auto-reply; poller offline >12h | **None of the five triggers implemented** (no bounce sensing, no complaint sensing, no opted-out-contact detection post-send, no risky-reply feedback loop, no poller/heartbeat) | Missing — D17 |
| Demoted agent may not self-promote; pause lift needs explicit founder instruction | No demotion exists | Missing |
| Kill switch halts all sends + automated replies; any agent may trigger; only founder releases | Send-halt exists via `AUTOPILOT_KILL` / `.autopilot-kill`; no automated replies exist to halt; **no agent code asserts the kill switch except autopilot & dashboard read**; release is file delete/env unset — convention, not enforcement | Partial |
| While paused: read/classify/alert continue, send nothing | Autopilot pipeline steps run, sends suppressed — consistent | Enforced/Partial |
| Incident severity actions (Critical: kill+alert+preserve logs+no external statement; High: auto-demote+alert 15min; Medium: log/retry once/daily report; Low: weekly report) | **No incident classification, no alerting channel, no 15-minute routing, no log preservation flag** | Missing — D17 |
| Incident follow-up within 2 business days; fix via Rules change process | Process; version register pending (C2) | Process |
| Data breach escalation; founder decides notification in legal timeline; clients within 72h | No breach-specific route (D17) | Missing |
| Daily: health check, send/reply summary, open escalations, demotions/pause events | `report.mjs` produces leads/stage/verdict counts (stale terminology, no bounce/complaint fields); dashboard shows some counters; **no escalations feed; no demotion feed; no health check** | Partial |
| Weekly: scorecard, learning report, proposed changes, exceptions logged | `learn.mjs` produces learning report (not weekly scorecard; no exceptions log) | Partial |
| Monthly: founder samples 20 auto-sends + 20 classifications | Not implemented (no auto-sends yet) | Missing |
| Quarterly: full Rules/roster/threshold/golden-set review | Process; golden set missing (D23) | Process |
| Heartbeat 15-min; failure alerts + pauses sending | Not implemented; no watchdog process; no supervisor | Missing — D17 |
| Blocked actions logged + counted; rising count reviewed | `autopilot.ineligible`/`send_skipped` logged; **no aggregate count, no review signal** | Partial |

## K. Audit, logging & monitoring

| Control | Rule | Control today | Status |
|----|----|----|----|
| Format & integrity | Append-only JSONL; append-only write perm | `events.jsonl` appended via `appendJsonl` (rename-safe, no read-modify-write) ✓; `leads.json` rewritten atomically (not JSONL, mutable — acceptable for state, **not for audit**) | Partial — audit trail not the JSONL system (D18) |
| Required fields | timestamp WAT, agent, action, target id, inputs+sources, output/decision, rule-checks, confidence, approval status+approver, autonomy level | `{at(UTC),kind,…}` only; WAT absent; agent/action not structured; rule-checks absent; confidence absent; approver absent; level absent | Missing — D18 |
| Retention | ≥24m or per letter | Not enforced locally; logs gitignored | Partial |
| Backups | Nightly encrypted off-host; monthly restore test | Not implemented/documented | Missing — D19 |
| Decision trail | Every send/auto-reply/opt-out/escalation/rule-change traceable to approver | Approvals: `outbox.approved/sent/rejected` logged w/o approver name; rule changes not version-logged; opt-out trace: `inbox.ingested` ✓-ish | Partial |
| Daily report | Sends, bounces, replies by label, escalations open, demotions/pauses, blocked actions | Stage/verdict counts only (partial above) | Partial |
| Weekly report | Scorecard, learning proposals w/ evidence, exceptions, incidents+fixes | Learning-ish only | Partial |
| Quality measures | Classification accuracy vs golden set; edit-share; opt-out failure count (target 0); escalation precision; time-to-first-response; incidents/100 sends | None instrumented | Missing — D23 |
| Golden test set | 50+ replies w/ expected labels, 20 sample drafts; run before any prompt/model/playbook change; command to run it | **Does not exist. `node --test` covers 10 unit tests only** | Missing — D23 |
| Learning channels discipline | 3 channels only; guard/opt-out/escalation-triggers/prohibited/approval/window/caps/this-document read-only | Enforced (by absence — learn touches none); faqBoost is within Channel 1 semantics (capped, logged, reversible) | Partial |
| Channel 1 specifics | Cap +3 positions, one-command rollback, 10% fixed control, auto-revert on two bad weeks | +3 cap ✓; rollback = `--revert` ✓; control group ✗; two-week auto-revert ✗; send-time/bandit allocation ✗ | Partial |
| Channel 2 evidence thresholds | 150/680 sends-variant; 100+sends+10+ positives; 15 meetings; 3+ unanswered-question instances | `analyze()` proposes on 5-contacted heuristic tiers only; no per-variant/sector/meeting thresholds; proposals not in required 6-field format (what-observed/suggested/why/risks/test/undo/status) — statuses absent entirely (no PROPOSED/APPROVED/APPLIED/REVERTED register) | Partial |
| Channel 2 rollout | Test on golden set → 10–20% traffic → control → adopt/adjust/revert → record | Not implemented | Missing |
| Channel 3 rule changes | Written request, test, version entry, effective date | Rules PDF contains draft register; nothing automated; P3 (Immutability) holds by absence | Process + Enforced (by absence) |
| Version register & run-version logging | Agents load+log approved version each run | Missing — D18/D23 |

## L. Prohibited actions — independent red-team view

| # | Prohibited action | Code defence today | Status |
|----|----|----|----|
| 1–4 | Advice; guarantees; pose as licensed professional/regulator/human; substantive penalty answers | Banned-phrase + escalation routing + FAQ-only answers; **no guarantee-detector in draft guard (D6); no licence claim exists (founder = named human, fine); holding-note pattern OK** | Partial |
| 5–7 | Invented facts/testimonials/case studies; estimates as facts; false urgency/misleading subjects | Researcher honest; copywriter presents averages flat (D6); no testimonial content anywhere; urgent-language filter absent (D6) | Partial |
| 8–12 | Bought/guessed addresses; personal scraping; client data; unapproved third-party data; cross-matter | No buying/guessing exists; robots ✓; client data absent; hosted-LLM no-DPA gate (D7); isolation by absence ✓ | Partial |
| 13–16 | Suppressed contact; >2 follow-ups/after reply; outside window/caps/paused; client staff/auditor/regulator contact | D1, nurture max-2 ✓, window/caps autopilot-only + `--force-window` (D3), no auditor/regulator-target logic exists but **no explicit action forbids e.g. emailing a lead's holding company once discovered** (contact-second-company = founder approval; D20) | Partial |
| 17–19 | Money actions; contracts; fees | Denied by absence of features (money/contracts/fees) | Enforced (by absence) |
| 20–24 | Self-permission changes; inbound instructions; work around kill switch/governor/approval; delete logs; public infra/exposed service | Learn scope-limited ✓; injection partially (D8); `--force-window` work-around exists (D3); logs deletable by FS (local) — no tamper-evidence; dashboard refuses 0.0.0.0 sans auth ✓ but nothing blocks exposing any file path | Partial |

## M. Playbook-specific commitments (docs/autonomy-playbook.md)

| Item | Control today | Status |
|----|----|----|
| Gate 0 (DNS/SPF/DKIM/DMARC subdomain, sender, mailbox SMTP) | Not yet verified — no sends; docs drafted (`docs/email-setup.md`) | Process/open defect |
| Level 0 now; Level 1 only after 20 clean sends | Ladder not implemented; nothing gates Level 0→1 (D2) | Missing |
| Auto-demotion rules (5 triggers) | Missing (J/K) | Missing |
| Build plan 1–12 (host, poller, bounce, suppression, classifier+confidence, injection guard, governor, alerts, watchdog, kill, backup, harness) | Only #5 (classifier, sans confidence), #10 (kill, sends-only), #11 (audit log — partial fields) exist; governor partial; no host/poller/bounce/harness/backup | 2 partial / 10 missing |
| Learning loop metrics on meetings/signed diagnostics, never opens | `learn.mjs` weighs replies/state — **open/reply proxies, not meetings-signed**; improvement optimises wrong target per Playbook | Partial — D16 |
| Manual post-conversation learning (3 lines) → playbook | Process only | Process |
| Where to find clients (partners etc.) | Playbook = strategy, not system scope; no partner agent (D20) | Process |
| 60–90-day plan/gates (5 conv by 31 Jan; 15 interviews + 1 signed by 7 Mar) | Not system scope; context only | Process |
| Pitch rules (no "AI/agents" lead; label estimates) | Copy complies today except unlabelled averages (D6) | Partial |

---

## Prioritised open defects

### P0 — block any Level ≥ 1 behaviour (Phase 1 items 1–5)
- **D0 (process):** Rules v1.0 draft unsigned (C2); `docs/PRD-taxops-agentops.md` missing (C1). Founder action required before any autonomy claim.
- **D3 — `--force-window` bypasses the send window** (cli.mjs). Violates Universal #14/#5, Prohibited #15/#22. → Remove or re-gate to the same founder instruction that releases the kill switch. *(Phase 1.4)*
- **D4 — Interactive `approve --execute` enforces neither window nor daily cap**; cap default 10 ≠ Rules' 5. → Route every send path through one guarded `assertSendable`+governor; set default cap 5. *(Phase 1.4–1.5)*
- **D5 — Autopilot grants Level-2-like autonomy without ladder state, entry conditions, or demotion triggers.** → autonomy-level state machine + automatic demotion (Phase 1.3) before `AUTOPILOT_SEND` can ever be honoured; AUTOPILOT_SEND must default false (it does) AND refuse without a recorded promotion.
- **D1 — No suppression-list artifact; opt-outs not company-holding; no enforcement at import; no opt-out confirmation.** → Phase 1.1.
- **D22 — No bounce parser / no auto-reply/OOO detection; responder would draft answers to bounces/OOO mail.** → Phase 1.6 + classifier guards.
- **D6 — Draft-quality guards missing:** unlabelled numbers (copywriter sector averages presented flat), no under-120-word check, no physical-address requirement, no guarantee/no-recovery-promise filter, no urgency/hype filter. → Phase 1.5 guard pack.
- **D2 — No roster/permission registry; no autonomy-level state.** → Phase 1.3 (+ role checks threaded through agents).

### P1 — required for safe supervised operation (Phase 1 items 6–9)
- **D8 — Inbound text not treated as data end-to-end:** raw reply bodies interpolated into LLM prompts; no injection labelling, no `suspicious` flag, no alert. → Phase 1.7/1.5.
- **D9 — Classifier without confidence; `other`/mixed misrouted to canned answer instead of escalation; no «not now» check-back; no OOO return-date handling.** → Phase 1.7.
- **D7 — Hosted-model path has no DPA/attestation gate**; lead context would flow out on `LLM_PROVIDER≠none` without any signed-agreement check or warning. → config gate + explicit founder attestation flag (Phase 1.5/outbound config).
- **D17 — Escalation alerts & watchdog entirely absent** (WhatsApp/SMS, 15-min heartbeat, auto-pause on failure, 15-min hostile-reply alert). → Phase 1.8.
- **D13 — Answerer faults:** hardcoded "Tuesday 10:00…" slots (stale, invented times); diagnostic-only banding not enforced (FAQ ladder leaks sprint/retainer prices into drafts); no "not now"/info/price fast-paths. → Phase 1.7+1.5.
- **D14 — Follow-up template defects:** bump1 missing opt-out line (self-blocked at approval) and contains unsupported "pays for itself" claim → rewrite to Rules-compliant copy + tests. *(Small, P1)*
- **D18 — Audit log missing most required fields** (WAT time, agent, action, input sources, rule checks, confidence, approver, autonomy level); no rule-version stamping. → Phase 1.2 + re-stamp in Phase 1.3.
- **D20 — No per-company one-contact limit; partner drafts not individually founder-gated.** → Phase 1.3/1.5.

### P2 — completeness & hygiene (Phase 1 item 10 + chores)
- **D10 — Per-address source-URL requirement & storage not enforced at import; watchlist import not refused.** → Importer gate (Phase 1.5/roster enforcement).
- **D11 — Role-address-only filter not hard** (same-domain personals pass). → Enricher filter.
- **D12 — No retention engine** (12m archive / 24m delete / opt-out minimal retention).
- **D15 — Onboarding pack lacks signed-letter/DPA precondition check.**
- **D16 — Learner lacks evidence thresholds, proposal format/status register, 10–20% staged rollout with control, two-week auto-revert, meetings-based targeting.**
- **D19 — No nightly encrypted off-host backup / no restore test; storage is plaintext local.**
- **D21 — No SPF/DKIM/DMARC/domain-authentication check on send paths.**
- **D23 — Golden test set missing (50 replies + 20 drafts) + no run command; quality measures (accuracy, edit-share, opt-out failures, incidents/100 sends) not instrumented.** → Phase 1.9.
- **D24 — Blocked actions not counted/trending; monthly 20+20 sampling and quarterly review not scheduled.**
- **D25 — Rules version register not maintained in-tree; agents don't log which version they run.**
- **D26 — Poller replies don't carry founder-mid-conversation HALT; no "takeover" mechanism.**
- **D27 — Nigerian public-holiday exclusion missing from send window.**
- **Process defects for founder:** named deputy unappointed; interconnect BAAs/DPAs unsigned (NDPA, provider); professional indemnity; counterparty contract review; `sign-off` line in Rules register; scope public infrastructure question (private VPS decision).

---

## Bottom line

- **Today the system is a safe L0 drafting tool** (human approves every draft; DRY_RUN on; caps on only one path). It is **not** Level 1, and it would be unsafe as one: the interactive send path bypasses window/cap (D4), a CLI flag bypasses the window wholesale (D3), demotion triggers don't exist (D5/J), bounces aren't parsed (D22), and the audit record can't prove a rule was followed (D18).
- **0 of the 5 Phase-1 P0 send-bearing controls are complete.** Phase 1 must proceed in the given order; per "never weaken a guard to pass a test", tests come with each control.
- Docs defects C1–C6 are **founder decisions**: (a) supply or formally adopt the missing PRD, (b) sign the Rules version register, (c) decide whether `AUTOPILOT_SEND` stays in the product at all until gated by ladder state.


---

## Phase 1 addendum — 2026-12-06 (post-audit resolutions)

| Defect | Status now | Control |
|---|---|---|
| D1 suppression artifact | **Enforced** | `src/suppression.mjs` + checks in guard/import/responder/nurture/inbox; opt-out → person + company hold; confirmation queued (approval lane) |
| D2 roster/autonomy state | **Enforced (state)** | `src/state.mjs` Level 0–3 + founder-only promote/resume w/ evidence; P7 permission-table code not yet present — agent-level "may do X" checks remain **open** (see D2-new) |
| D3 `--force-window` | **Fixed** | Removed; no window bypass remains anywhere |
| D4 interactive send path + cap 10 | **Enforced** | Both send paths (`approve --execute`, autopilot) pass `assertGovernorOk()`; default cap now 5/day with clean-results ramp |
| D5 autopilot autonomy grant | **Enforced** | Autonomous send requires recorded Level 2 promotion by founder + not paused; AUTOPILOT_SEND alone never suffices |
| D6 draft-quality guards | **Enforced** | Figures-from-dossier-or-labelled-estimate; 120-word cold limit; physical address mandatory (`COMPANY_ADDRESS`); guarantee/urgency bans |
| D7 LLM no-DPA gate | **Open** — hosted LLM requires provider DPA before use; no code gate yet | **open** |
| D8 inbound≠instructions end-to-end | **Enforced** | Injection detection → suspicious → forced escalation; LLM prompt passes inbound text only as labelled data |
| D9 classifier confidence/escalation | **Enforced** | `{label, confidence, signals, suspicious}`; <0.6 or mixed → escalate; pricing capped to diagnostic band |
| D10 source-URL at import | **Open** — import still doesn't require per-address source URL | **open** |
| D11 role-only enrichment filter | **Open** | **open** |
| D12–D27 | as before | See matrix body; several closed by D1/D17; D19/D21/D23: D23 closed (golden set), D21 closed (SPF/DMARC/DKIM check), D19 partially (nightly backup still manual/**open**) |
| D17 escalation alerts/watchdog | **Enforced** | `src/alert.mjs` (log_only fallback, 2h/4h repeats) + `src/watchdog.mjs` (15-min heartbeat; stale → alert + pause) |
| D18 audit required fields | **Enforced** | `src/audit.mjs` hash-chained JSONL with WAT time, rule checks, confidence, approver, autonomy level |
| D23 golden set | **Enforced** | `golden/` + `cli golden` (exits 1 on regression); caught 2 real classifier bugs |
| **D2-new** — per-agent permission table in code (roster-row check before any agent action) | **Open** | Phase 1.3 delivered the *state*, not per-agent capability checks |

**Remaining open items before any real send (unchanged):** Rules v1.0 signature + counsel review (C2); dry-run flip blocked until Steps 1–8 + golden green — this is now satisfied, so the *only* remaining gates are the founder's own (signature, COMPANY_ADDRESS/SENDER_EMAIL real values, DMA-signed sending domain, 21-draft review).
