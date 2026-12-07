# AgentOps — Nigerian TaxOps & Claims Recovery outbound machine

Agentic sales-ops for the Nigeria 2026 compliance wave (e-invoicing, TIN validation, VAT/WHT recovery).
Designed for **a founder + 2–4 people**, human-in-the-loop, lawful recovery only.

## Hard guardrails (non-negotiable)

- **DRY_RUN defaults to true.** Nothing is sent until you set credentials *and* explicitly approve each draft.
- **Every outbound email goes through the guard + outbox.** By default each send needs explicit approval (`approve <id> --execute`). Autonomous sending exists only as an explicit opt-in: `AUTOPILOT_SEND=true` + `DRY_RUN=false` + SMTP creds, capped per day, kill-switchable, fully logged (see Autopilot below).
- **Banned content** (evasion/fraud/kickbacks) is blocked at the guard layer — see `src/guard.mjs`.
- **Escalation triggers** (penalties, audits, guarantees, NDPA/press/fraud) route to a human. We never answer those autonomously.
- **Opt-out is absolute** — a lead marked `opted_out`/`do_not_contact` can never be mailed by this system.
- **No legal or tax advice.** Answers are process + reconciliation guidance; specialists handle interpretation.
- **NDPA 2023 aware** — we process as data processors; clients remain controllers; redacted samples, signed DPA, minimum retention.
- Public web fetching is polite, rate-limited, identifying (user-agent + contact), and only when `--web` is passed.
- No scraping of private data, bypassing ToS, or impersonation. Search discovery needs your own API key.

## The agents

| Agent | File | Does | Never does |
|---|---|---|---|
| Enricher | `agents/enricher.mjs` | Source published role inboxes from company sites (polite fetch, identifying UA) or `--web` search when keyed; marks `published_on_site`/`needs_manual_contact` | Guess or invent personal addresses |
| Prospecting | `agents/prospecting.mjs` | Import CSV lead lists; optional keyed web discovery | Collect personal data without basis; spam |
| Research | `agents/research.mjs` | Dossier: sector/turnover/invoices/VAT, pain signals, website title/meta (if `--web`) | Fabricate facts; scrape logged-in areas |
| Scoring | `agents/scoring.mjs` | ICP score 0–100 → tier1-call/tier2-email/tier3/disqualified with reasons | Hide reasons from the operator |
| Copywriter | `agents/copywriter.mjs` | Personalised cold email (+ proposal skeleton), facts cited from dossier | Invent numbers; guarantee outcomes |
| Outbox/Approval | `agents/outbox.mjs` | Compliance gate → human approval → (optional) SMTP send | Send without `--execute` and explicit approval |
| Autopilot | `agents/autopilot.mjs` | Scheduled unattended pass: replies → answers → bumps → rescore → draft; capped auto-send | Send when disabled/killed/over cap; touch opted-out leads |
| Inbox Triage | `agents/inbox.mjs` | Classify replies (interested/meeting/pricing/question/opt-out/OOO/escalate) | Auto-unsubscribe logic mishandling |
| Responder | `agents/responder.mjs` | Draft answers from `knowledge/faq.md` (+ optional LLM rewrite, guarded) | Answer legal/guarantee/penalty questions |
| Nurture | `agents/nurture.mjs` | Day-3 bump + day-8 value-add; max two follow-ups; honours opt-out | Nag indefinitely |
| Report | `agents/report.mjs` | Pipeline, ICP distribution, tier-1 call list, replies awaiting human | Pretend pipeline is revenue |
| Orchestrator | `agents/orchestrator.mjs` | import → research → score → draft pipeline | Run blindly against bad data |

## Run it

```bash
cd /home/user/Niche
node agent-ops/src/cli.mjs demo           # full dry-run against sample-leads.csv (7 Nigerian mid-caps)
node agent-ops/src/cli.mjs import leads.csv
node agent-ops/src/cli.mjs research --web # fetches public homepages politely
node agent-ops/src/cli.mjs score
node agent-ops/src/cli.mjs draft --limit 5
node agent-ops/src/cli.mjs outbox         # review pending approvals
node agent-ops/src/cli.mjs approve <id>   # mark approved (no send)
node agent-ops/src/cli.mjs approve <id> --execute   # DRY_RUN=false + SMTP creds required
node agent-ops/src/cli.mjs ingest-reply   # drop reply .txt/.eml files into agent-ops/inbox/
node agent-ops/src/cli.mjs answer         # draft FAQ-based answers (pending approval)
node agent-ops/src/cli.mjs bumps          # day-3 / day-8 follow-ups (pending approval)
node agent-ops/src/cli.mjs report         # pipeline markdown -> logs/
node --test agent-ops/tests/*.test.mjs
```

## Control Room (private, local-only) — phase 1

The Control Room is a phone-first page (Today / Approve / Replies / More + **PAUSE EVERYTHING**) that
shows what the agents did, asks you for decisions, and stops everything with one button.
It calls the **same guarded functions as the CLI** — it cannot send, raise limits, edit records, or
override any safety check.

- Start: `node agent-ops/src/cli.mjs control-room` → http://127.0.0.1:8788
- **Loopback only** — non-loopback bind is refused; it is never deployed or exposed.
- **Passkey (WebAuthn) required**; first visit enrols the founder device, then enrolment closes.
  Automatic logout (8h, sessions kept in memory). If the passkey is lost, reset it **on the machine**:
  `node agent-ops/src/cli.mjs control-room-auth-reset` (the web page can never reset it).
- Inbound email is shown as escaped plain text; any instructions inside it are treated as data only.
- Every click is written to the audit log. DRY_RUN stays on; nothing is sent without your approval.
- Build status: phase 1 ("minimal room") and phase 2 ("Safety") built; phases 3–5 per docs/control-room-guide.md are not built.

### Phase 2 — Safety view

`/safety` (linked from More, and from red items on Today) shows, in plain words:

- **Do-not-contact list** — every entry with when and why; add a person/company/domain (takes effect instantly);
  **remove only with the founder's name plus a typed written-permission note** (`removeSuppression` is never bypassed,
  and no agent path exists to it). An opt-out holds the person *and* their company until you lift it.
- **Blocked actions** — refusals read from the audit chain (a send stopped by a check, a rejected draft, a removal, a slow-down).
- **Times the system slowed itself down** — automatic demotions in plain words, and whether sending is paused.
- **Email identity checks** — "Run check now" calls the real SPF/DMARC/DKIM check and records the result.
- **Safety limits cannot be changed here** — the screen offers no way to raise caps, open hours, or disable checks.

Phone alerts use the founder's bridge: put `ALERT_WEBHOOK_URL` in `agent-ops/.env` (never commit it), then run
`node agent-ops/src/cli.mjs alerts-test`. It prints `delivered: "webhook"` **only** after the bridge returns HTTP 2xx;
with no URL, an unreachable URL, or an error it honestly reports `log_only` / `webhook_failed` / `webhook_http_<status>`
and the alert stays in `agent-ops/data/alerts.jsonl`. The Safety screen shows "not connected yet" until a real delivery exists.

## Autopilot (scheduled daily job)

`node agent-ops/src/cli.mjs autopilot [file.csv] [--web] [--drafts N] [--cap N]`

Runs the whole loop headlessly: ingest replies → draft FAQ answers → day-3/day-8 bumps → (optional) import/enrich/research with `--web` → rescore → draft cold emails. Every draft is compliance-guarded; **no send happens unless all of these are true**:

1. `AUTOPILOT_SEND=true` in `.env` (default `false`), and
2. `DRY_RUN=false` and SMTP creds are set, and
3. the kill switch is off — neither `AUTOPILOT_KILL=1` in the environment nor the file `agent-ops/.autopilot-kill` exists, and
4. fewer than today's governor allowance were recorded today (audit.jsonl action `sent`). The allowance ramps 5 → 10 → 15 per day only on clean results (≥20 then ≥50 sends, bounce <3%, zero complaints); `AUTOPILOT_DAILY_SEND_CAP` can clamp it lower but never raise it.
5. the autonomy state records a recorded founder promotion to **Level 2** (`cli state` / `cli promote --level 2 --by "…" --evidence "…"`) and no pause is on (`cli resume …` lifts it, evidence required);
6. every send — interactive `approve --execute` and the autopilot pass alike — passes the same governor (kill → pause → window → cap) and the same content guard (suppression, opt-out line, sourced figures, ≤2 links, physical address, banned language, SPF/DMARC/DKIM sender authentication).

Real-send honesty gates (Rules v1.0 is **draft, unsigned**): no real email, no mailbox connection, and no `DRY_RUN=false` until the Rules are signed and counsel has reviewed — see `docs/rule-to-control-matrix.md` and `docs/rules-of-engagement.md`.

``approved_dryrun` backlog is never auto-sent — it needs an explicit human `approve --execute`, and even that now passes through the same governor (window, cap, ramp, kill/pause). Ineligible drafts stay in the outbox. Everything is logged (`autopilot.sent`, `autopilot.ineligible`, `autopilot.cap_reached`, `autopilot.send_skipped`, `autopilot.run`).

Scheduling (on a machine that stays up — e.g. your server, not this sandbox):

```cron
30 6 * * * cd /path/to/Niche && agent-ops/scripts/autopilot.sh >> agent-ops/logs/cron.log 2>&1
```

Do NOT put this repo's scheduled run in GitHub Actions while the repo is public — Actions logs would expose lead data. Use a private runner or your own cron.

## Configure

Copy `agent-ops/.env.example` → `agent-ops/.env` and fill what you need. Everything works in template mode with **zero API keys**. `LLM_PROVIDER=openai_compatible` + `LLM_API_KEY` enables model-rewritten drafts (still guarded); `SMTP_*` enables live sending (still requires `DRY_RUN=false` and explicit approval); `IMAP_*` is reserved for a future live poller — for now, drop reply files into `agent-ops/inbox/` (export from any mailbox; no mail-shop credentials required in the MVP).

## Sample data provenance
`data/sample-leads.csv` is **fictional example data** — demonstrates format and scoring only. Build your real list from CAC/verified B2B sources you have lawful access to.

## Known limits (honest)

- Reply classification is keyword-based (plus optional LLM); misroutes are possible — every answer waits for approval anyway.
- Email deliverability is your responsibility: authenticate the domain (SPF/DKIM/DMARC), warm it up, and respect NDPA/consent norms. Cold email to business role addresses is still regulated; keep lists clean and honour "stop" instantly.
- We do not scrape LinkedIn/other walled gardens; we use public sources or CSVs you supply.
- SMTP/IMAP integrations are minimal (nodemailer lazily loaded for SMTP; IMAP poller not yet wired).

## Roadmap

1. Live IMAP reply ingestion + threading (imapflow)
2. Proposal generator from closed-loop deal context (PDF)
3. VAT/WHT recovery calculation packs per sector
4. Next.js/Vercel dashboard: pipeline kanban, approvals UI, meeting booking link, per-client portal for retainer reporting
5. WhatsApp Business Platform channel (opt-in only, templates approved)
6. Multi-tenanting for partner accounting firms

## Verified target lists (2026-12-06)

- `data/targets-verified-public.csv` — 23 real Nigerian entities sourced from public filings/press (15 direct, 8 professional-services channel). Turnover figures cited per row in `turnover_source`; `verification_status` graded. **21 rows carry published role-based inboxes with the source URL in `email_source`; 2 rows (Forvis Mazars, Ikeja Hotels) have no published email and park at `needs_contact` — never guessed.**
- `data/targets-watchlist.csv` — 34 named, sourced candidates you must verify before import (turnover not public or ambiguous).
- `scripts/merge-targets.mjs` — merge CAC-furnished exports + the verified seed into `targets-import.csv` (dedupe by RC/company token, `--min-turnover`).
- See `docs/taxops-target-list.md` for the FY2025 factsheet (enforcement dates, penalties ss.103/104 NTAA), the 120-target expansion quotas, and the NDPA method.

## FAQ & playbook
`knowledge/faq.md` is the single source of truth for answers, pricing bands, objection handling and escalation rules. Update it as you learn — the Responder agent reads it live.

## Docs
- `docs/PRD.md` — the product requirements document: problem, approach, limitations, risks, monetisation, rollout, Gate-1 validation bar.
- `docs/agents.md` — every agent: what it does, guardrails, quality, upgrades.
- `docs/email-setup.md` — open-source email options (Mailu/Stalwart/Mailcow/Postal/listmonk) vs a business-mailbox SMTP path; recommendation and DNS checklist.

## Ops console (dashboard) — local only, never deployed

```bash
node agent-ops/src/dashboard.mjs          # 127.0.0.1:8787
node agent-ops/src/cli.mjs dashboard      # same thing
DASHBOARD_PORT=9000 node agent-ops/src/dashboard.mjs
```

Serves a single-page console for the whole loop: send-mode badges (DRY_RUN / auto-send / approval gate), kill-switch state, sends-today vs cap, pipeline counts, **one-click Approve / Approve-and-send / Reject** for every pending draft (bodies included for review), replies needing a human, recent events, on-demand report rebuild, and buttons to run report/answer/bumps/score/learn/autopilot. Read-only outside the action buttons; loopback by default and, if you ever bind it to a non-loopback interface, it **refuses to start without DASHBOARD_USER and DASHBOARD_PASS** (basic auth, constant-time compare). Lead PII never leaves the machine — do not deploy or tunnel it without thinking hard.

## Learning loop — "it gets better every run", honestly

Every operation is already logged (`data/events.jsonl`, `data/leads.json`). Distil it:

```bash
node agent-ops/src/cli.mjs learn            # writes logs/learning-<ts>.md (report only)
node agent-ops/src/cli.mjs learn --apply    # ALSO writes data/learning.json (responder FAQ boost, capped +3)
node agent-ops/src/cli.mjs learn --revert   # delete agent-ops/data/learning.json
```

Report covers: contacted/replied/reply-rate, by ICP tier, by ICP band, by sector, avg days-to-reply, subjects that preceded replies, FAQ sections that earned positive replies. Proposals are PROPOSALS — lead scoring and copy change only when you decide (the `--apply` switch just boosts FAQ sections the Responder re-ranks from, and it is reversible). Nothing auto-mutates code, weights or copy.

## Client onboarding pack

```bash
node agent-ops/src/cli.mjs onboard <leadId|company> [--out logs/pack.md]
```

Generates a personalised `logs/onboarding-*.md`: welcome letter, engagement outline (₦1.5m–₦5m diagnostic → sprint/retainer decision), NDPA 2023 / DPA posture (ITECH as processor, client as controller, 72h breach notice, 30-day deletion), the complete data checklist (VAT 201s, WHT credit notes, rejection reports, TIN master, Rev360 read-only invite, ERP CSV export, named contacts), timeline and sign-off. Draft for human review before sending — not an engagement letter, not legal advice.

## Demo-on-request

Replies requesting a demo are classified `meeting` by the inbox triage; the Responder drafts an answer offering the 20-minute read-only walkthrough (see `knowledge/faq.md` → "Demo request"). Approve like any draft — nothing auto-sends.
