# TaxOps AgentOps: Autonomy, Clients and Monetisation Playbook

> Source of truth: attached PDF `TaxOps AgentOps Autonomy, Clients and Monetisation Playbook.pdf` (dated 2026-12-07, author "Me", marked **draft / pending founder sign-off**).
> This markdown is a verbatim text extraction (tables flattened to text). Where this file and the PDF
> disagree, the PDF governs. Saved into the repo on 2026-12-06 so the rules can be enforced and versioned in-tree.


<!-- page 1 -->
TaxOps AgentOps: Autonomy, Clients and 
Monetisation Playbook
Dec 7, 2026  ·  Me
Executive summary
Run the system on earned autonomy, not zero supervision: agents own research, drafting,
first-touch email, follow-ups and routine replies, while a human keeps anything involving
advice, pricing, contracts or delivery. Your buyers (CFOs and heads of tax) buy on
credibility, and one bad automated email can burn the sending domain, trigger an NDPA
complaint or read as unlicensed tax advice.
The five priorities for the next 30 days:
1. Finish Gate 0: SPF/DKIM/DMARC on an outbound subdomain, a real sender address,
mailbox SMTP wired.
2. Send batch 1 (10 or fewer, direct targets first, channel partners last).
3. Build the mailbox poller and bounce handling. Without them nothing can be
autonomous.
4. Hold 5 real conversations a week and log every outcome.
5. Grow the lead list from 23 to 150+, because the learning loop cannot learn from 23
leads.
The realistic first-year outcome is roughly ₦60m-₦460m depending on execution (section
8), not ₦1.39bn. The larger figure is a year-2 outcome that needs group mandates and a
delivery team.
Autonomy ladder
Autonomy is granted level by level, and each level has entry conditions the system must
meet on real data. The same measurements trigger an automatic drop back one level.
Page 1 of 22

<!-- page 2 -->
Automatic demotion rules (drop one level and alert you):
Bounce rate above 5% in any rolling 50 sends.
Any spam complaint, blocklist listing or provider warning.
Any reply that reaches a person after they opted out.
Level What agents do
alone
Entry condition Caps Human role
0. Assisted
(now)
Research,
score, draft
Gate 0
complete
None sent
without
approval
Approve every
send and reply
1. Supervised
sends
Same, plus
scheduled
sending of
approved
drafts and
follow-ups
First 20 sends
clean
5-10 sends/day,
Mon-Fri 07:30-
17:30 WAT
Approve drafts;
review replies
daily (30 min)
2. Capped
autopilot
First touch and
the two follow-
ups on leads
above a score
threshold
50 sends with
bounce under
3%, zero
complaints,
zero opt-out
failures
10-15
sends/day, kill
switch, auto-
pause rules
Spot-check 20%
of drafts; handle
escalations
3.
Autonomous
FAQ replies
Answer
playbook
questions when
classifier
confidence is
high; book
meeting times
About 200
sends, 30+ real
replies handled,
zero wrong-
answer
incidents
Replies only
from the
playbook;
anything
uncertain
escalates
Weekly review of
all auto-replies;
handle
escalations
Never
autonomous
n/a n/a n/a Penalties,
disputes,
assessments,
NDPA incidents,
pricing,
contracts,
delivery
Page 2 of 22

<!-- page 3 -->
Any auto-reply a human later judges wrong or risky.
Mailbox poller offline for more than 12 hours.
Why this shape: Level 3 is the realistic ceiling for this niche. Pushing past it saves little
time (the remaining 20% of replies are the valuable ones) and adds legal and reputation
risk.
Technical build plan
The PRD's pipeline stops at file-drop reply handling and a laptop-hosted runtime, and both
block autonomy. Build in this order, because each item unlocks the next.
# Component Job Build notes
1 Always-on host Keep agents running when
your laptop is off
Small private VPS with no public
ports, or a mini PC with a UPS
and a second internet line
(power and connectivity
outages are routine). Reconcile
with the PRD rule "never on
public infra": private means no
inbound exposure, secrets in an
encrypted .env , SSH by key
only.
2 Mailbox poller Read replies automatically IMAP polling every 5-10 minutes
on the outbound mailbox.
Thread replies to the original
send by Message-ID and In-
Reply-To.
3 Bounce parser Detect hard and soft
bounces
Parse delivery status
notifications; hard bounce =
suppress forever, soft bounce =
retry once then suppress.
Page 3 of 22

<!-- page 4 -->
# Component Job Build notes
4 Suppression list Make opt-outs absolute One file checked before every
send and every reply. Keyword
plus classifier detection of
"stop", "remove me",
"unsubscribe", and legal-style
objections.
5 Reply classifier Label each reply Categories: interested,
question, objection, not now,
opt-out, out-of-office, bounce,
hostile/legal. Output a
confidence score. Opt-out and
hostile/legal are rule-based first,
model second.
6 Untrusted-input
guard
Stop prompt injection from
inbound email
Treat reply text as data only.
Strip instructions, never let reply
content change tools, settings
or recipients.
7 Deliverability
governor
Throttle or pause
automatically
Daily cap, send window, domain
warm-up ramp (5, 10, 15/day),
pause on bounce or complaint
thresholds, weekly blocklist and
DMARC report check.
8 Escalation alerts Reach you fast Push to WhatsApp or SMS on
interested, question outside
playbook, hostile/legal, and any
demotion event. Target
response time under 4 business
hours.
9 Watchdog Notice when something dies Heartbeat every 15 minutes;
alert if poller, sender or
scheduler stops; daily self-test
of send and receive.
10 Kill switch Stop everything instantly One command and one phone-
reachable trigger that halts
sends and auto-replies.
Page 4 of 22

<!-- page 5 -->
Model choice: use templates for first touch and a model only for personalisation and
classification. If a hosted model is used, sign the provider's data processing terms first
and never send client data through it. A local open-weight model costs quality but keeps
lead data on your machine.
Build effort (my estimate): items 1-5 and 9-10 are about 2-3 weeks of part-time work. That
is the minimum for Level 1; do not wait for items 6-12 before sending batch 1.
Learning loop
The system can only improve as fast as outcomes arrive, and at 10-15 sends a day
outcomes arrive slowly. Design the loop around that limit rather than pretending it away.
The statistics problem. To tell a 10% reply rate from a 15% reply rate with reasonable
confidence, you need roughly 680 sends per variant (my calculation, 80% power, 5%
significance). At 10 sends a day that is months. So small A/B tests on subject lines will
mostly produce noise until volume grows, and the early "learning" is really you reading
replies.
What to log for every lead: source, score and tier, sector, turnover band, role contacted,
variant, send date and weekday, each follow-up, reply label, meeting held (yes/no),
diagnostic proposed, diagnostic signed, objection text, and loss reason.
# Component Job Build notes
11 Audit log and
backups
Prove what happened Append-only JSONL of every
decision, draft, send and reply;
nightly encrypted backup off
the host.
12 Evaluation
harness
Catch regressions A golden set of 50+ sample
replies with expected labels and
answers; run it before any
prompt, model or playbook
change.
Page 5 of 22

<!-- page 6 -->
Guardrails on learning:
The guard layer (banned content, opt-out line, no invented figures, escalation
triggers) is outside the learning loop and cannot be modified by it.
Every automatic change is logged with before and after values and can be reverted
with one command.
A weekly one-page report goes to you: what changed, what the evidence is, what is
proposed.
Optimise for meetings and signed diagnostics, never for opens or raw reply counts. A
reply that says "stop" is a negative outcome.
What it learns Method Minimum data before
acting
Auto-apply?
Subject and
opening
variants
Bandit allocation
(shift traffic toward
the better variant
gradually) with a 10%
fixed control group
150+ sends per variant
for a hint, 680 for a
firm conclusion
Allocation only, within
caps
Which sectors
and sizes reply
Reply and meeting
rate by sector and
turnover band
100+ sends and 10+
positive outcomes
overall
No: proposes a
scoring change for
your approval
ICP score
weights
Re-fit weights on
meeting and signed
outcomes, not on
replies alone
15+ meetings No: proposed, shown
with before and after
rankings
FAQ answer
ranking
Rank answers by how
often they preceded a
meeting
30+ answered
questions
Yes, capped (+3
positions), reversible
in one command
Send timing Reply rate by
weekday and hour in
WAT
200+ sends Yes, inside the
permitted window
only
Objection
library
Cluster objections
from real replies
20+ objections No: drafts new
playbook entries for
your approval
Page 6 of 22

<!-- page 7 -->
If results fall for two consecutive weeks after a change, the system reverts that
change and flags it.
Manual learning that matters more right now: after each of your first 20 conversations,
write three lines (what they said, what surprised you, what you would change). Feed
those into the playbook by hand. That is faster and more reliable than any model at this
volume.
Where to find paying clients
Because outbound email will start slowly, rank channels by how fast they produce a
conversation with someone who can pay, and run several in parallel.
Who is likely to pay (qualify before you contact): VAT-registered, ₦1-5bn turnover
(priority) up to ₦20bn, B2B invoicing at volume, an ERP or accounting package already in
use, a finance lead below CFO-board level who is stretched, and at least one visible
trigger (multiple entities, recent audit queries, growth, or a rejected-invoice backlog).
Disqualify companies with a large in-house tax team, businesses that invoice mostly
consumers, and anyone below ₦100m turnover (toolkit only).
Rank Channel Why it converts First action What to expect
1 Accounting and
audit firm partners
(ICAN and CITN
members, mid-tier
firms)
They hold many
clients with the
same problem
and lack delivery
capacity
Offer a referral or
white-label desk;
send your sample
diagnostic
A few
introductions per
partner once trust
exists; slow to
start
2 ERP and
accounting-
software
implementers
(SAP, Oracle, Sage,
Dynamics, Odoo,
local resellers)
Their clients'
invoices are
failing validation
now, and they get
blamed
Offer a joint
technical-plus-tax
readiness session
High-intent leads;
they often want a
revenue share
3 Founder-led
LinkedIn and
WhatsApp
outreach to
finance leads
Personal, fast,
and your
strongest
credibility
channel
10 personalised
touches a day from
the same dossier
The main source of
your first 20
conversations
Page 7 of 22

<!-- page 8 -->
Rank Channel Why it converts First action What to expect
4 Webinars co-
hosted with
partner firms
30 finance people
in a room beat
300 cold emails
One session in
January titled
around the March
deadline pressure
30-60 registrants,
5-10 conversations
if run well
5 Business
associations
(MAN, LCCI,
NACCIMA, sector
groups, ICAN
district societies)
Trusted
gatekeepers with
member
newsletters
Offer a free
readiness talk and
a downloadable
checklist
Member
introductions; one
talk can produce
several leads
6 Bank corporate
and SME
relationship
managers
They hear about
cash-flow pain
from penalties
first
Brief them on the
diagnostic as
something they
can recommend
Occasional warm
referrals
7 Public filings and
registries (NSE
disclosures, CAC
records,
association
member
directories)
Verified, lawful
source for the
target list
Build the 150-lead
list with source
URLs
The supply feed
for the agents
8 Your funnel
(exposure check,
calculator,
WhatsApp
booking)
Inbound from
people already
worried
Publish short
posts and
checklists that link
to it; ask partners
to share
Small at first;
compounds with
content
9 Referrals from
every happy
diagnostic
The cheapest and
highest-trust
source
Ask for two
introductions at
delivery, in writing
Becomes 30% or
more of pipeline by
year 2
10 Local press and
commentary when
NRS publishes
enforcement
figures
Authority and
inbound
Offer comment to
business media
Irregular; builds
credibility
Page 8 of 22

<!-- page 9 -->
Volume math to plan around (assumptions, not benchmarks): to get 20 interviews you
need roughly 100-200 qualified touches across channels, because most outreach gets no
answer. Email alone from 23 leads will not reach 20 interviews, so channels 3, 4 and 1 carry
that goal.
Client-facing pitch
Lead with their money at risk, prove you understand the mechanics, remove the risk of
trying you, and make the next step small. Do not lead with "AI" or "autonomous agents": a
finance chief hears hype, and the technology is your internal advantage, not their
purchase reason.
The four-beat story clients should see:
1. Exposure. "Invoices rejected at the gate put input VAT credits at risk, and late or
wrong filings carry fixed and daily penalties. Here is your estimated range." (Loss
framing is more motivating than gain framing, and the figure must be labelled an
estimate with the method published.)
2. Mechanism. Show exactly why invoices fail (TIN mismatches, field errors, supplier not
on the system) so they see you know the problem at the level of their own data.
3. Safe first step. A fixed-fee, fixed-scope diagnostic of 5-10 days with a named senior
owner, a data protection agreement before any data access, and read-only access.
4. Proof path. A redacted sample diagnostic now; a real case study with consent later.
Psychology applied to this buyer:
Buyer reality What it means What to do
Fear of blame if
something goes wrong
The CFO's career risk
outweighs the company's
savings
Position the diagnostic as
protection and documentation:
"you can show the board you
checked"
Status quo bias "Our auditor signs it off" is
comfortable
Contrast what an auditor
attests with what fails at the
gate; do not attack the auditor,
make them an ally
Authority sensitivity They trust specifics and
names of provisions
Cite the actual provisions
accurately; have a senior
consultant sign the diagnostic
Page 9 of 22

<!-- page 10 -->
Risk reversal (choose what you can honour):
Fixed price and fixed scope, stated up front.
If the diagnostic finds nothing recoverable above its fee, the fee is credited against
any follow-on work. (Decide whether you can afford this before offering it.)
50% upfront, 50% on delivery.
Success fees only on credits actually recovered, capped, and defined in the
engagement letter.
Honesty rules for everything shown to clients:
No invented testimonials, logos or results. Until you have real ones, say so and show
the sample diagnostic instead.
Label every figure as estimated or actual, with the source.
Do not promise recoveries or guarantee outcomes.
If asked whether a message was automated, answer truthfully. Sign emails with a real
person and company.
Likely objections and the honest answer:
Buyer reality What it means What to do
Low attention, high
workload
Long emails get ignored Under 120 words, one number,
one question
Fee anxiety toward the
CEO
The CFO needs a justification
they can forward
Provide a one-page cost-of-
inaction summary they can
forward unchanged
Distrust of cold
outreach
They have seen many scams
and vendors
Real company details, a
published privacy notice, a
named human, an easy opt-out
Objection Response approach
"We have an auditor" "Audit attests the books. This checks what is being
rejected and what credit is stranded. Happy to
share findings with your auditor."
"We're not affected yet" "Enforcement for the mid-size cohort starts in Q1
2027. Rejections cost VAT now, and fixing data
takes 60-90 days."
Page 10 of 22

<!-- page 11 -->
Sales assets
These are templates with placeholders. Verify every legal citation and figure with your
senior tax consultant before the first send; the section references below come from your
PRD and I have not checked them against the statutes.
First-touch email (under 120 words):
Objection Response approach
"What does it cost?" State the diagnostic fee range plainly; the sprint is
quoted after findings.
"Send me information" Send the one-pager and sample diagnostic, and ask
for a 20-minute call date in the same message.
"We'll do it in-house" Offer the diagnostic as a second opinion or as a
template pack for their team.
"Is my data safe?" Data processing agreement first, read-only access,
deletion at end of mandate, 72-hour breach notice.
"Not now" Ask permission to check back at a named date and
log it; one follow-up only.
Page 11 of 22

<!-- page 12 -->
Subject: [Company] and e-invoice rejections: quick estimate
Hello [Name],
Since NRS e-invoicing began, TIN and field mismatches are causing invoice 
rejections that can put input VAT claims at risk. For a [sector] company of 
[Company]'s size, our rough estimate of yearly exposure is ₦[low]-₦[high] (an 
estimate; method here: [link]).
We run a fixed-fee 5-10 day diagnostic that shows which invoices fail, why, 
and what is recoverable.
Would a 20-minute call next week be useful?
[Sender name], [Title]
ITECH Groups Nigeria | [address] | [phone]
If you would rather not hear from us, reply "stop" and we will not contact 
you again.
Follow-up 1 (day 3): one new fact (a deadline, a rejection example by sector), the same
single question, and the opt-out line. Follow-up 2 (day 8): a one-line close: "I will not chase
further. If timing changes, the exposure check is at [link]." After that, silence.
Reply scripts for the playbook (the agent drafts, the level decides who sends):
Interested: thank them, offer two specific 20-minute slots, confirm the best channel
(call or WhatsApp). Escalate to you immediately.
Asks price: "The diagnostic is ₦[range], fixed scope, 5-10 days. Any larger work is
quoted after findings." Never quote sprints or retainers by email.
Asks for information: attach the one-pager and sample diagnostic; repeat the call
request.
Not now: thank them, ask for a check-back month, log it, send nothing else.
Opt-out: confirm removal in one line, add to the suppression list at once, send nothing
further.
Legal, penalty or dispute question: do not answer. Send a short holding reply ("I want a
senior colleague to look at this properly, expect a reply from us by [time]") and
escalate.
One-pager (client-facing, one page):
1. The problem in one line and the dated enforcement context.
Page 12 of 22

<!-- page 13 -->
2. What the diagnostic covers: rejection classification, naira at risk versus recoverable,
workpapers, recommendations.
3. Fixed fee range, timeline, named senior owner.
4. How data is protected: data processing agreement, read-only access, deletion, 72-
hour breach notice.
5. What happens next: a 20-minute call, then a signed engagement letter.
6. Contact details and the estimate disclaimer.
Sample redacted diagnostic (build this before the first meeting): a 3-4 page note built
from a fictional company with clearly invented data and a label saying so. Sections: scope,
method, rejection classification by cause, naira at risk and recoverable (with
assumptions), top five fixes, 30-60-90 day plan. Replace it with a real redacted one after
pilot 1, with consent.
Discovery call (20 minutes):
1. Which invoicing and accounting system do you use, and how are invoices submitted
today?
2. Have you seen rejections or mismatches since e-invoicing began? How many,
roughly?
3. Who owns TIN and customer master data?
4. Are input VAT and withholding credits reconciled monthly?
5. Who else has to agree to a project like this (CEO, auditor, holding company)?
6. What would make this a priority before March?
7. Close: propose the diagnostic, state the fee range, and agree the next date before the
call ends.
Engagement pack checklist: engagement letter (scope, fees, success-fee definition,
limitation of liability), data processing agreement, data request checklist, access method
(read-only exports preferred), timeline, named owners on both sides.
Monetisation and financial model
Every figure below is a planning estimate built on your PRD's price ladder and my
assumptions, not a forecast. Dollar figures use the PRD's working rate of about ₦1,390 to
$1.
Price ladder and policy:
Page 13 of 22

<!-- page 14 -->
Funnel assumptions per 1,000 qualified touches:
The PRD's 10% reply target and 12-15% after learning sit above the base case. Treat them
as stretch until your first 100 sends say otherwise.
First-12-month revenue scenarios (assumptions shown so you can change them):
Rung Price Pricing policy
Free lead magnet Free Exposure check, calculator, one-
page audit; the only free item
Diagnostic ₦1.5-5m Pilot 1 may be ₦1.5-2.5m in
exchange for written case-study
rights; afterwards ₦2.5m is the
floor
Sprint (60-90 days) ₦15-50m Quoted after diagnostic findings;
40% on signing, 30% mid-way,
30% on delivery
Retainer ₦2-8m per month per group Invoiced monthly in advance; 6-
month minimum; 30-day notice
after that
Success fee 15-30% of credits actually
recovered, capped
"Recovered" defined in the
engagement letter and paid on
credit notes received, not on
estimates
Partner referral 10-15% of first-year fees (my
proposal, adjust to market)
Paid only when the client pays; no
payment for introductions that do
not convert
Small firms (under
₦100m)
Template toolkit, low or no fee Goodwill and referrals; no custom
work
Case Reply rate Replies to meetings Meetings to paid diagnostic Meetings Diagnostics
Conservative 5% 30% 20% 15 3
Base 8% 40% 25% 32 8
Page 14 of 22

<!-- page 15 -->
Reading the scenarios: the PRD's ₦1.39bn target is about three times my stretch case. It
requires group-level retainers at the top of the ₦2-8m range, many sprints, and large
success fees, which is realistic only with a delivery team and 12-24 months of track record.
Capacity check (assumed hours, replace with your own): a diagnostic at about 60 hours,
a sprint at about 300 hours, and a retainer at about 25 hours a month. The base case then
needs roughly 720 hours of diagnostics, 600 of sprints and 375 of retainers, about 1,700
hours in the year, which is close to a full-time job before any selling. You cannot deliver the
base case alone alongside a day job, so plan a subcontractor bench from the first sprint.
Cash flow rules:
50% upfront on every diagnostic; no work starts before the engagement letter and
data processing agreement are signed.
Net-14 payment terms with a stated late-payment policy.
Success-fee cash arrives 60-120 days after the work (credits take time); never budget
it as monthly income.
Keep a business account separate from personal funds and hold three months of
fixed costs before hiring.
Add VAT to invoices where applicable and confirm treatment with your accountant.
Cost side: direct tooling cost is low (hosting, mailbox, optional model usage, domain, list
sources). The real cost is your time. Set a personal boundary now: how many hours a week,
for how many weeks, with what pass/fail numbers, before you stop or change direction.
Later revenue, only after validation: white-label the agent system to partner firms (per-
seat or revenue share), a template pack for firms under ₦500m, group-level retainers
across entities, and audit-defence work after a diagnostic. Do not sell the agent system
Line Conservative Base Stretch
Diagnostics 6 at ₦2.5m = ₦15m 12 at ₦2.5m = ₦30m 25 at ₦2.5m = ₦62.5m
Sprints 1 at ₦20m = ₦20m 2 at ₦30m = ₦60m 4 at ₦35m = ₦140m
Retainers 1 at ₦3m for 6 months
= ₦18m
3 at ₦4m for 5 months
avg = ₦60m
5 at ₦5m for 7 months
avg = ₦175m
Success
fees
₦5m ₦20m ₦80m
Total ₦58m (about $42k) ₦170m (about $122k) ₦457.5m (about $329k)
Page 15 of 22

<!-- page 16 -->
itself first. It adds a product-support burden and dilutes the trust-based positioning.
Legal, compliance and risk
I am not a lawyer. Have a Nigerian data-protection lawyer and your senior tax consultant
confirm each item below before the first send. The items are the ones most likely to hurt
you, listed by order of damage.
Must resolve before sending:
Professional standing. Confirm who in your firm is registered or licensed to give tax
advice in Nigeria, and who signs diagnostics. Marketing "tax advisory" without the
right registration is a risk to the firm and to the person signing.
Data protection (NDPA 2023). Confirm whether the firm must register with the
Nigeria Data Protection Commission, document a legitimate-interest assessment for
outreach, and keep a record of processing for lead data. Your privacy notice must
match what the system really does.
Outbound email rules. Include a clear sender identity, a physical address, a working
opt-out, and honour opt-outs instantly. Contact only role addresses published by the
company itself.
Professional indemnity insurance. Obtain cover before the first paid diagnostic,
because an error in a recovery estimate is a plausible claim.
Engagement letter and data processing agreement templates reviewed by counsel,
including limitation of liability, success-fee definition, deletion at end of mandate, and
breach notice terms.
Employment contract check. If you hold a day job, confirm there is no outside-work,
conflict-of-interest or client-overlap clause.
Automation-specific risks:
Risk Likelihood x
impact
Control
Auto-reply gives something that
reads as tax or legal advice
Medium x High Replies come only from the
playbook; trigger words (penalty,
assessment, dispute, audit, court,
lawyer) always escalate; no
guarantee language
Page 16 of 22

<!-- page 17 -->
Transparency rule: the system may draft and send under your company's name, but it
must never claim to be a human who personally wrote a message it did not write, and it
must answer truthfully if asked whether a message was automated.
Risk Likelihood x
impact
Control
Hallucinated facts about a
company
Medium x High Template-first drafts; every figure
from the dossier or labelled
assumption; failed fetches
recorded, never invented
Prompt injection through inbound
reply text
Medium x High Reply content is data only and
cannot alter tools, recipients or
settings; classifier output limited
to fixed labels
Domain reputation burned Medium x High Outbound subdomain, warm-up
ramp, caps, bounce and complaint
auto-pause
Auto-responder loops and out-of-
office replies
High x Low Detect auto-reply headers; never
reply to out-of-office, bounce or
no-reply addresses
Reply sent to the wrong person or
thread
Low x High Thread matching by Message-ID;
recipient locked to the original
lead; no CC or forwards by agents
Hostile or legal-threat reply
answered by a bot
Low x High Hostile and legal categories always
escalate to a human and pause all
outreach to that company
Lead data or client data leaks Low x High Encrypted storage, no client data
in third-party models, deletion
schedule, access limited to you
Enforcement dates slip again Medium x
Medium
Lead with live rejection costs and
credit recovery, not only the
deadline; keep a second message
ready that does not mention a date
Page 17 of 22

<!-- page 18 -->
What the PRD is still missing
The PRD is strong on safety and honesty. It is thin on the things that decide whether
money arrives. These gaps are ordered by how much they threaten the outcome.
# Gap Why it matters Fix
1 No founder time budget You have a day job; selling
and delivery both need
hours
Fix a weekly number (for
example 10 hours: 5
conversations, 2 reviewing
replies, 3 delivery or
building) and defend it
2 No plan to reach 20
interviews
23 leads and email alone
will not get there
Add the channel plan in this
document (founder
outreach, partners,
webinar) with weekly
targets
3 Revenue model does not
reach the target
PRD model sums to ₦625-
925m against ₦1.39bn
Adopt the scenario table
here or list the levers that
close the gap
4 No delivery capacity plan Selling faster than you
can deliver damages the
reputation the system
builds
Cap concurrent
diagnostics at 3, name a
subcontractor bench, set a
hiring trigger at retainer #2
5 Always-on hosting
unresolved
A laptop-only runtime
cannot be autonomous
Choose a private always-on
host (section 3) and update
the PRD's runtime rule
6 Reply handling is file-
drop
The #1 failure mode
(stalled replies) stays
open
Build the mailbox poller and
bounce parser before Level
1
7 No statistical plan for
learning
A/B tests at your volume
produce noise
Use the sample-size table
here; rely on manual
learning until volume grows
8 ICP lacks ability-to-pay
and disqualifiers
High scores can still be
unwinnable
Add the qualification and
disqualification rules to
scoring
Page 18 of 22

<!-- page 19 -->
# Gap Why it matters Fix
9 No sales stage definitions
or CRM-lite
Without definitions,
conversion rates mean
nothing
Define stages (contacted,
replied, meeting,
diagnostic proposed,
signed, delivered, lost) and
log a loss reason for each
10 Professional registration,
insurance and contract
templates unchecked
A single error or claim
could end the business
Complete the "must
resolve before sending" list
in section 9
11 No sample diagnostic You are selling something
prospects cannot see
Build the redacted sample
before the first meeting
12 No positioning against
Big-4 and local
incumbents
Buyers will compare you Write a three-line
difference: speed, niche
focus, a named senior
owner, fixed scope and
price
13 No discount and payment
policy
Cheap early deals set the
price for everyone
Adopt the pricing policy in
section 8
14 No prompt-injection
defence
Inbound email is
untrusted input
Add the untrusted-input
guard (section 3, item 6)
15 No data retention and
subject-request
procedure
NDPA obligations apply
to lead data too
Define retention periods, a
deletion routine, and who
answers data-subject
requests within the legal
timeline
16 No continuity plan Power and connectivity
outages stop an always-
on system
UPS, second connection,
off-host backups,
watchdog alerts
17 No agent evaluation set Changes to prompts or
models can silently
degrade replies
Build the 50-reply golden
set and run it before every
change
18 No partner contract
terms
Referral and white-label
deals invite disputes
Draft a one-page partner
agreement: fee, trigger,
exclusivity, data handling
Page 19 of 22

<!-- page 20 -->
90-day plan and weekly scorecard
The plan runs from 7 December 2026 to about 7 March 2027 and lines up with the
January-March enforcement pressure. December and early January are slow for
corporate decision-makers in Nigeria, so those weeks favour setup and warm channels
over email volume.
# Gap Why it matters Fix
19 No fallback if
enforcement slips again
The "why now" collapses Prepare a message set built
on credit recovery and live
rejections without dates
20 No personal stop-loss Projects like this drift Write the pass/fail numbers
and the date you will
review them (section 11)
Window Focus Done when Gate
7-20 Dec Gate 0 and Level 0
launch: DNS, sender,
mailbox SMTP, review
the 21 drafts, build
sample diagnostic, one-
pager, engagement and
data agreement
templates, start the
poller
Batch 1 (10 or fewer,
direct targets) sent;
opt-out and bounce
handling tested
If DNS or warm-up
cannot be verified, do
not send
21 Dec-3
Jan
Light period: follow-ups
only, founder LinkedIn
and WhatsApp touches,
partner conversations,
expand the lead list
5 partner or ERP-
implementer
conversations booked;
lead list at 80+
None
4-31 Jan Validation push: batches
of 10-15 a day, webinar
with a partner firm, daily
30-minute reply review
At least 5 real
conversations held by 31
Jan
Fewer than 5
conversations by 31 Jan:
re-scope or stop (the
personal stop-loss)
Page 20 of 22

<!-- page 21 -->
Weekly scorecard (fill it every Friday; the first three lines are the only ones that matter
before Gate 1):
Window Focus Done when Gate
1-28 Feb Level 1 to Level 2 review,
first diagnostics
proposed, learning
report 1
50 clean sends; at least
10 conversations; 1
diagnostic proposed
Level 2 only if bounce
under 3% and zero
complaints
1-7 Mar Review point At least 15 interviews, 1
diagnostic signed, lead
list at 150+
Decide: continue,
narrow the wedge, or
stop
Metric Target Source
Real conversations held (calls,
meetings, WhatsApp threads with a
decision-maker)
5 a week from January Your log
Interviews completed toward the 20-
interview bar
Cumulative, 20 by end of
March
Your log
Diagnostics proposed and signed 1 signed by 7 March Pipeline stages
Sends, bounce rate, complaints Under 5% bounce, zero
complaints
Mailbox and
governor
Reply rate and positive reply rate Track only; judge after 100
sends
Classifier
Time to first response on interested
replies
Under 4 business hours Audit log
Escalations open more than 1 business
day
Zero Alert queue
Current autonomy level and any
demotion events
Recorded Governor
Hours you spent on selling, delivery,
building
Within your weekly budget Self-report
Page 21 of 22

<!-- page 22 -->
Personal stop-loss (write your own numbers into this): pass if you have held 5 or more
real conversations by 31 January and 15 or more interviews plus 1 signed diagnostic by 7
March. Fail on either means narrow the wedge (for example, professional-services firms
only) or stop, rather than adding features.
Decisions needed
These are the choices only you can make. The first four block the first send.
Evidence note: no external sources were looked up for this document. Legal and tax
references come from your PRD, conversion and sample-size figures are my assumptions
or calculations, and the naira-to-dollar rate is the PRD's working figure. Verify before
relying on any of them.
Sending setup: business-mailbox SMTP on an outbound subdomain (recommended)
or self-hosted mail; confirm SPF, DKIM and DMARC and the real sender address.
Batch 1 scope: the 15 direct targets first in groups of 10 or fewer, channel partners last.
Always-on host: private VPS or a mini PC with UPS and second connection.
Weekly hours you will commit, and the date of your personal stop-loss review.
Autonomy ladder: accept the level entry conditions and automatic demotion rules in
section 2.
Model choice: templates plus a local model, or a hosted model with a signed data
processing agreement.
Diagnostic pricing: pilot 1 at ₦1.5-2.5m with case-study rights, then ₦2.5m floor.
Risk reversal: whether you can afford to credit the diagnostic fee when nothing
recoverable is found.
Delivery bench: who delivers if two diagnostics land in the same fortnight.
Partner approach: referral terms (10-15% proposal) and timing, after pilot 1 converts.
Legal checks: professional registration, NDPC position, insurance, employment
contract.
Budget for list expansion (registries, directories, any paid source that is lawful and
published).
Page 22 of 22
