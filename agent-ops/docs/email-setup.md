# Email setup — open-source options and the recommendation for this business

Written 2026-12-06. Two different jobs exist; do not confuse them:
- **Job A — send ~20–50 personalised emails a month** (this outbound system, with your approval).
- **Job B — host mailboxes / send thousands** (a company needing an MTA).

## Verdict up front
**For Job A, do not self-host an MTA yet.** Use your existing business mailbox SMTP (Google Workspace, Microsoft 365, Zoho Mail free tier, Fastmail — pick whichever you already pay for) with **nodemailer** (MIT, already wired into `agent-ops/src/agents/outbox.mjs`). That is the fastest, cheapest, most deliverable path — and still "open source where it matters" (the sender code is MIT). Self-host (below) only when Job B or volume justifies it: **~50+ personalised sends/week**, or you want self-hosted inbound so replies and bounces drop straight into `agent-ops/inbox/`.

## Open-source options compared (verified Oct–Dec 2026)

| Project | License | RAM | What it is | When it fits |
|---|---|---|---|---|
| **Mailu** | **MIT** (most permissive) | 1 GB (3 GB w/ ClamAV) | Complete mail server: Postfix+Dovecot+Rspamd, web admin + REST API, DKIM in UI, MTA-STS/DANE, per-user daily send limit (default 200), Roundcube/SnappyMail webmail | **Best first self-host for a small VPS.** Receives mail too → pipe replies into `agent-ops/inbox/` |
| **Stalwart** | **AGPL-3.0** (Community) or proprietary Enterprise | ~1–2 GB | Single Rust binary: SMTP, IMAP4rev2, JMAP, POP3, CalDAV/CardDAV/WebDAV. DKIM w/ auto-rotation, MTA-STS, DANE, TLS-RPT, native clustering (Enterprise), built-in spam classifier; no webmail yet (planned post-1.0); releases 0.16.x (Oct 2026), config model changed recently — expect docs lag | You want the modern single-binary path and accept younger software; very strong long-term pick |
| **Mailcow** | **GPL-3.0** | 6 GB + 1 GB swap (8 GB realistically) | Postfix+Dovecot+Rspamd+SOGo+ClamAV+MariaDB+Redis bundle from Servercow (Germany), web UI, active releases (2026-10, 21 Oct 2026), sells support | Only if you want the **whole groupware** anyway (SOGo webmail/calendar/ActiveSync). Overkill for Job A |
| **Postal** | Open source, slow-moving | ~1–2 GB (Rails) | Outbound-only "self-hosted SendGrid": per-message tracking (accept/defer/reject + full SMTP response), webhooks, dashboard | When you need **delivery analytics per message** more than you need inboxes; slower release cadence — evaluate against your needs before adopting |
| **listmonk** | **MIT** | <1 GB + Postgres | Self-hosted newsletter/mailing-list/campaigns on Postgres | NOT for cold outbound. Fine later for a retainer-client newsletter you *opted-in* readers want |
| **OpenSMTPD + Dovecot + Rspamd** | ISC / MIT / Apache-2.0 | <1 GB | Roll-your-own trio | Only if you enjoy mail ops as a hobby — maximal control, maximal responsibility (PTR, DANE, TLS certs, RBLs all on you) |

Avoid: random "bulk mailer" scripts; anything promising "unlimited cold email" — those torch IPs and domains.

## The parts that actually decide deliverability (any option)
1. **Dedicated sending domain or subdomain** — e.g. `mail.itechgroups.com` or `outbound.itechgroups.com`, separate from your main domain's reputation.
2. **SPF** — `v=spf1 include:<your-provider-spf> -all` on that domain.
3. **DKIM** — selector + public key from your provider (Zoho/Google/M365 give it in their DNS panels; Mailu/Stalwart generate it in the UI).
4. **DMARC** — start `v=DMARC1; p=none; rua=mailto:you@example.com`, tighten to `p=quarantine` then `p=reject` once clean.
5. **PTR/rDNS** matching HELO — self-host only; VPS must allow port 25 explicitly (many block it; ask before paying).
6. **Warmup** — weeks 1–2: 3–5/day → weeks 3–4: 10–15/day → month 2+: 20–40/day. Monitor Google Postmaster Tools + blacklists.
7. **List hygiene** — only published role inboxes (the enricher enforces this), opt-out honored instantly (inbox classifier sets the absolute do-not-contact flag), one-click unsubscribe line (the guard enforces its presence).
8. **Reply handling** — pipe inbound to `agent-ops/inbox/` (Maildir/mbox drop or Mailu content filter → script) so triage never misses one.

## Wiring this repo (30 minutes)
```bash
# agent-ops/.env
SENDER_NAME="Olabode Ilesanmi"
SENDER_EMAIL=ola@<yourrealdomain.com>   # the authenticated mailbox
REPLY_TO=ola@<yourrealdomain.com>
COMPANY_NAME="ITECH GROUPS NIGERIA"
COMPANY_WEBSITE=https://<yourrealdomain.com>
SMTP_HOST=smtp.<provider>.com            # e.g. smtp.zoho.com / smtp.gmail.com / smtp.office365.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=ola@<yourrealdomain.com>
SMTP_PASS=<app-password-or-mailbox-password>   # prefer an *app password*, never your login password
DRY_RUN=true                             # flip to false ONLY when you are ready
AUTOPILOT_SEND=false                     # keep false until you trust the pipeline end-to-end
AUTOPILOT_DAILY_SEND_CAP=5
```
Then: `node agent-ops/src/cli.mjs approve <draftId> --execute` (single reviewed send), or the Ops Console **Approve & send** button, or — only when ready — flip `AUTOPILOT_SEND=true` and let the capped, kill-switched, business-hours (Mon–Fri 07:30–17:30 WAT) autopilot do its small daily quota. `README.md` has the full autopilot safety contract.

## Recommendation for ITECH right now
1. **This week:** business-mailbox SMTP via nodemailer (zero new infra; nodemailer is MIT). Authenticate SPF/DKIM/DMARC for the subdomain first — no auth, no sends.
2. **When > ~50 sends/week or you want inbound self-hosted:** Mailu on a small VPS (1–2 GB RAM, MIT, simplest path) — it receives too, so replies flow back automatically.
3. **If you outgrow Mailu or want the modern stack:** Stalwart (AGPL, ~1–2 GB, JMAP-native).
4. **Mailcow** only if the company wants full groupware anyway; **Postal** only if per-message delivery analytics become a requirement; **listmonk** later, for opted-in client newsletters only.
5. **Never:** send from an unauthenticated fresh IP "cold", to personal addresses, or after an opt-out. The guard blocks the content that gets domains blacklisted; the inbox triage kills the list entries that opted out.

## What I cannot do for you from here
- Configure DNS at your registrar (no registrar access; this environment only reaches package registries).
- Verify SPF/DKIM/DMARC lookups for you (same reason) — you can check with `dig TXT _dmarc.<yourdomain>` or your provider's setup checker, or mxtoolbox (their free check).
- Actually send the 21 pending drafts without your explicit go and the SMTP credentials above.
