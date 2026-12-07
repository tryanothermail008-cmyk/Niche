import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
process.env.DATA_DIR = '/tmp/agent-ops-test-data'; process.env.DRY_RUN = 'true'; process.env.APPROVAL_REQUIRED = 'true';
fs.rmSync('/tmp/agent-ops-test-data', { recursive: true, force: true });
const { parseCsv } = await import('../src/csv.mjs');
const { scoreLead } = await import('../src/agents/scoring.mjs');
const { contentViolation, assertSendable } = await import('../src/guard.mjs');
const { normalizeLead } = await import('../src/agents/prospecting.mjs');

test('csv parser handles quotes', () => {
  const rows = parseCsv('a,b,c\n"hello, world",2,"x""y"\n');
  assert.equal(rows[0].a, 'hello, world'); assert.equal(rows[0].b, '2'); assert.equal(rows[0].c, 'x"y');
});
test('scoring tiers tier-1 healthcare lead', () => {
  const lead = normalizeLead({ company: 'Test Clinic', website: 'https://clinic.ng', sector: 'healthcare', turnover_ngn: '2400000000', staff: '180', vat_registered: 'yes', invoice_volume_monthly: '1400', location: 'Lagos', contact_name: 'Ada Obi', contact_role: 'Finance Manager', contact_email: 'a@clinic.ng', pain_signals: 'tin_mismatch_rejections;input_vat_unclaimed' });
  const { score, verdict } = scoreLead(lead);
  assert.ok(score >= 55, `score ${score}`); assert.match(verdict, /tier/);
});
test('guard blocks banned phrases', () => {
  assert.ok(contentViolation('We hide income from NRS'));
  assert.ok(!contentViolation('We help you stay compliant with the NRS'));
});
test('sendable requires opt-out line', () => {
  const d = { subject: 'Your e-invoice rejections at Acme', body: 'Body without opt out' };
  const gate = assertSendable(d, { opted_out: false });
  assert.equal(gate.ok, false);
  assert.ok(gate.problems.some(p => /opt-out/.test(p)));
});
test('opt-out beats everything', () => {
  const d = { subject: 'Hi there and hello', body: 'Paragraph.\n\nReply "stop" to opt out.' };
  const gate = assertSendable(d, { opted_out: true });
  assert.equal(gate.ok, false);
});

test('sendable requires a plausible recipient', () => {
  const d = { subject: 'Your invoices and the NRS window', body: 'Body line.\n\nReply "stop" to opt out.', to: '' };
  const gate = assertSendable(d, { opted_out: false });
  assert.equal(gate.ok, false);
  assert.ok(gate.problems.some(p => /recipient/.test(p)));
});

test('pickEmail prefers same-domain role inboxes, rejects junk', async () => {
  const { pickEmail } = await import('../src/agents/enricher.mjs');
  const r = pickEmail(['newsletter@acme.com', 'info@acme.com', 'no-reply@acme.com', 'random@otherco.ng', 'bad-address', 'Finance@ACME.com'], 'acme.com');
  assert.equal(r[0], 'info@acme.com');
  assert.ok(r.includes('finance@acme.com') || r[0] === 'finance@acme.com');
  assert.ok(!r.includes('newsletter@acme.com'));
  assert.ok(!r.includes('bad-address'));
});

test('autopilot send gate is disabled by default', async () => {
  delete process.env.AUTOPILOT_SEND;
  process.env.DRY_RUN = 'true';
  const { assertAutopilotSend } = await import('../src/agents/autopilot.mjs');
  const gate = assertAutopilotSend();
  assert.equal(gate.ok, false);
  assert.match(gate.reason, /Level 0|AUTOPILOT_SEND/); // ladder gate now fires before the raw flag check
});


test('autopilot kill file disables sending', async () => {
  process.env.AUTOPILOT_SEND = 'true';
  process.env.DRY_RUN = 'false';
  process.env.AUTOPILOT_KILL = '1';
  const { assertAutopilotSend } = await import('../src/agents/autopilot.mjs');
  const gate = assertAutopilotSend();
  assert.equal(gate.ok, false);
  assert.match(gate.reason, /killed/);
  delete process.env.AUTOPILOT_KILL;
  process.env.DRY_RUN = 'true';
  delete process.env.AUTOPILOT_SEND;
});

// --- Phase 1 step 1: suppression list enforced before every send/reply (Rules §4 univers. 2; P1; Prohibited 13/15) ---
test('suppression artifact: add, match, permanent removal requires evidence', async () => {
  const sup = await import('../src/suppression.mjs');
  fs.rmSync('/tmp/agent-ops-test-data/suppression.json', { force: true });
  const a = sup.addSuppression({ scope: 'address', value: 'Stop@Example.ng', reason: 'optout', source: 'test' });
  assert.equal(a.added, true);
  assert.ok(sup.isSuppressed({ email: 'stop@example.ng' }).suppressed);
  assert.ok(!sup.isSuppressed({ email: 'other@example.ng' }).suppressed);
  assert.throws(() => sup.removeSuppression({ id: a.entry.id }), /evidence/);
  const r = sup.removeSuppression({ id: a.entry.id, by: 'founder', evidence: 'written request from contact on 2026-12-06' });
  assert.equal(r.removed, true);
  assert.ok(!sup.isSuppressed({ email: 'stop@example.ng' }).suppressed);
  fs.rmSync('/tmp/agent-ops-test-data/suppression.json', { force: true });
});

test('opt-out suppresses person AND holds the company', async () => {
  const sup = await import('../src/suppression.mjs');
  fs.rmSync('/tmp/agent-ops-test-data/suppression.json', { force: true });
  sup.recordOptout({ email: 'finance@acme.test', company: 'Acme Ltd', domain: 'acme.test', source: 'test' });
  assert.ok(sup.isSuppressed({ email: 'finance@acme.test' }).suppressed);
  assert.ok(sup.isSuppressed({ email: 'x@other.test', company: 'acme ltd' }).suppressed, 'company hold applies to other contacts');
  fs.rmSync('/tmp/agent-ops-test-data/suppression.json', { force: true });
});

test('send guard blocks suppressed recipient even with opt-out line present', async () => {
  const sup = await import('../src/suppression.mjs');
  const { assertSendable } = await import('../src/guard.mjs');
  fs.rmSync('/tmp/agent-ops-test-data/suppression.json', { force: true });
  sup.addSuppression({ scope: 'address', value: 'finance@blocked.test', reason: 'optout', source: 'test' });
  const d = { to: 'finance@blocked.test', subject: 'Your invoices and the NRS window', body: 'Paragraph here.\n\nReply "stop" to opt out.' };
  const gate = assertSendable(d, { opted_out: false, company: 'Blocked Co' });
  assert.equal(gate.ok, false);
  assert.ok(gate.problems.some(p => /suppressed/.test(p)));
  fs.rmSync('/tmp/agent-ops-test-data/suppression.json', { force: true });
});

test('importCsv refuses suppressed rows', async () => {
  const sup = await import('../src/suppression.mjs');
  const { importCsv } = await import('../src/agents/prospecting.mjs');
  fs.rmSync('/tmp/agent-ops-test-data/suppression.json', { force: true });
  sup.addSuppression({ scope: 'address', value: 'suppressed@import.test', reason: 'optout', source: 'test' });
  const csvPath = '/tmp/agent-ops-test-data/import-test.csv';
  fs.writeFileSync(csvPath, 'company,website,contact_email\nSuppCo,https://supp.test,suppressed@import.test\nFreshCo,https://fresh.test,fresh@fresh.test\n');
  const r = await importCsv(csvPath);
  assert.equal(r.suppressed, 1);
  assert.ok(!r.leads.some(l => l.contact_email === 'suppressed@import.test'));
  fs.rmSync('/tmp/agent-ops-test-data/suppression.json', { force: true });
});

test('ingest opt-out reply: suppresses, flags lead, queues ONE confirmation draft (never auto-sent)', async () => {
  const { ingestReplies } = await import('../src/agents/inbox.mjs');
  const { loadLeads, saveLeads } = await import('../src/store.mjs');
  const fsx = await import('node:fs');
  // seed a lead
  const leads = loadLeads();
  leads.push({ id: 'lead_optouttest0001', company: 'OptOutTest Ltd', domain: 'optouttest.test', contact_email: 'finance@optouttest.test', contact_name: 'Kemi', thread: [], drafts: [], stage: 'sent', opted_out: false, do_not_contact: false, created_at: new Date().toISOString() });
  saveLeads(leads);
  const dir = '/tmp/agent-ops-test-data/inbox-test'; fsx.rmSync(dir, { recursive: true, force: true }); fsx.mkdirSync(dir, { recursive: true });
  fsx.writeFileSync(dir + '/reply-lead_optouttest0001.txt', 'Please remove me from your list. Stop contacting me.');
  process.env.INBOX_DIR = dir;
  const r = await ingestReplies({ dir });
  const mine = loadLeads().find(l => l.id === 'lead_optouttest0001');
  assert.equal(mine.opted_out, true);
  assert.equal(mine.do_not_contact, true);
  const { isSuppressed } = await import('../src/suppression.mjs');
  assert.ok(isSuppressed({ email: 'finance@optouttest.test' }).suppressed);
  assert.ok(isSuppressed({ email: 'other@other.test', company: 'OptOutTest Ltd' }).suppressed);
  assert.equal((mine.drafts || []).filter(d => d.kind === 'optout_confirm').length, 1);
  assert.equal(mine.drafts.find(d => d.kind === 'optout_confirm').status, 'pending_approval');
  fsx.rmSync('/tmp/agent-ops-test-data/suppression.json', { force: true });
  delete process.env.INBOX_DIR;
});

// --- Phase 1 step 2: append-only hash-chained audit log (Rules §Audit; controls: JSONL, required fields) ---
test('audit entry carries every rule-required field + WAT timestamp', async () => {
  const { audit } = await import('../src/audit.mjs');
  fs.rmSync('/tmp/agent-ops-test-data/audit.jsonl', { force: true });
  const e = audit({ agent: 'sender', action: 'send', target: 'lead_abc123', inputs: [{ ref: 'draft_1', source: 'copywriter' }, { ref: 'dossier:acme.ng', source: 'research' }], output: 'sent', ruleChecks: { passed: ['suppression', 'window', 'cap'], failed: [] }, confidence: 0.9, approval: { status: 'approved', approver: 'founder' }, autonomyLevel: 0 });
  for (const k of ['ts_utc', 'ts_wat', 'agent', 'action', 'target', 'rule_checks', 'approval', 'autonomy_level']) assert.ok(k in e, `missing ${k}`);
  assert.match(e.ts_wat, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  assert.equal(e.inputs.length, 2);
  fs.rmSync('/tmp/agent-ops-test-data/audit.jsonl', { force: true });
});

test('audit chain verifies; tampering is detected; exports expose no update path', async () => {
  const aud = await import('../src/audit.mjs');
  const fs2 = await import('node:fs');
  const fp = '/tmp/agent-ops-test-data/audit.jsonl';
  fs2.rmSync(fp, { force: true });
  aud.audit({ agent: 'sender', action: 'send', target: 'lead_1' });
  aud.audit({ agent: 'triage', action: 'classify', target: 'lead_1', confidence: 0.8 });
  let v = aud.verifyAuditChain();
  assert.equal(v.ok, true); assert.equal(v.entries, 2);
  const exportNames = Object.keys(aud);
  assert.ok(!exportNames.some(n => /update|rewrite|replace|delete|clear/i.test(n)), 'no mutating exports on the audit log');
  const tampered = fs2.readFileSync(fp, 'utf8').replace('"classify"', '"DELETEDANON"');
  fs2.writeFileSync(fp, tampered);
  v = aud.verifyAuditChain();
  assert.equal(v.ok, false);
  fs2.rmSync(fp, { force: true });
});

// --- Phase 1 step 3: autonomy-level state, pause state, automatic demotion (Rules §Process; Playbook §2) ---
test('default state is Level 0, unpaused; autopilot gate refuses even with AUTOPILOT_SEND=true', async () => {
  const fs3 = await import('node:fs');
  fs3.rmSync('/tmp/agent-ops-test-data/state.json', { force: true });
  process.env.AUTOPILOT_SEND = 'true'; process.env.DRY_RUN = 'false';
  const { getState } = await import('../src/state.mjs');
  assert.equal(getState().autonomy.level, 0);
  const { assertAutopilotSend } = await import('../src/agents/autopilot.mjs');
  const gate = assertAutopilotSend();
  assert.equal(gate.ok, false);
  assert.match(gate.reason, /Level 0/);
  process.env.DRY_RUN = 'true'; delete process.env.AUTOPILOT_SEND;
});

test('promotion: founder name + evidence required; ladder moves one level at a time', async () => {
  const fs3 = await import('node:fs');
  fs3.rmSync('/tmp/agent-ops-test-data/state.json', { force: true });
  const { promote } = await import('../src/state.mjs');
  assert.throws(() => promote({ level: 1 }), /name/);
  assert.throws(() => promote({ level: 1, by: 'Founder' }), /evidence/);
  assert.throws(() => promote({ level: 2, by: 'Founder', evidence: '20 clean sends' }), /one level at a time/);
  const p1 = promote({ level: 1, by: 'Founder', evidence: 'Gate 0 complete; reviewed first 20 sends' });
  assert.equal(p1.level, 1);
  const p2 = promote({ level: 2, by: 'Founder', evidence: '50 sends, bounce 1.9%, zero complaints, zero opt-out failures' });
  assert.equal(p2.level, 2);
  const { getState } = await import('../src/state.mjs');
  assert.match(getState().autonomy.evidence, /bounce/);
  fs3.rmSync('/tmp/agent-ops-test-data/state.json', { force: true });
});

test('complaint triggers automatic demotion + pause; resume needs founder evidence', async () => {
  const fs3 = await import('node:fs');
  fs3.rmSync('/tmp/agent-ops-test-data/state.json', { force: true });
  const st = await import('../src/state.mjs');
  st.promote({ level: 1, by: 'Founder', evidence: 'gate0' });
  st.promote({ level: 2, by: 'Founder', evidence: '50 clean sends' });
  const r = st.demote({ reason: 'spam_complaint', detail: 'SpamCop report received' });
  assert.equal(r.demoted, true); assert.equal(r.level, 1);
  assert.equal(st.isPaused(), true);
  assert.throws(() => st.resumeSends({ by: '', evidence: 'any' }), /name/);
  assert.throws(() => st.resumeSends({ by: 'Founder' }), /evidence/);
  st.resumeSends({ by: 'Founder', evidence: 'abuse desk confirmed no further listing; root cause fixed' });
  assert.equal(st.isPaused(), false);
  fs3.rmSync('/tmp/agent-ops-test-data/state.json', { force: true });
});

test('rolling 50-send window demotes at >5% hard bounces', async () => {
  const fs3 = await import('node:fs');
  fs3.rmSync('/tmp/agent-ops-test-data/state.json', { force: true });
  const st = await import('../src/state.mjs');
  st.promote({ level: 1, by: 'Founder', evidence: 'gate0' });
  st.promote({ level: 2, by: 'Founder', evidence: '50 clean sends' });
  for (let i = 0; i < 50; i++) st.recordOutcome({ kind: 'send' });
  for (let i = 0; i < 3; i++) st.recordOutcome({ kind: 'hard_bounce' }); // 3/50 = 6% > 5%
  assert.equal(st.currentLevel(), 1);
  assert.equal(st.isPaused(), true);
  fs3.rmSync('/tmp/agent-ops-test-data/state.json', { force: true });
});

// --- Phase 1 step 4: single governor gate for ALL send paths; 5/10/15 clean-results ramp (Rules §Outbound; decision (d)) ---
test('governor window: weekday business hours in WAT only; holiday blocks', async () => {
  const { inSendWindow, isPublicHoliday } = await import('../src/governor.mjs');
  assert.equal(inSendWindow(new Date('2026-12-04T08:00:00+01:00')), true);   // Friday
  assert.equal(inSendWindow(new Date('2026-12-04T07:29:00+01:00')), false);  // before 07:30
  assert.equal(inSendWindow(new Date('2026-12-04T17:31:00+01:00')), false);  // after 17:30
  assert.equal(inSendWindow(new Date('2026-12-05T10:00:00+01:00')), false);  // Saturday
  assert.equal(inSendWindow(new Date('2026-12-06T10:00:00+01:00')), false);  // Sunday
  assert.equal(inSendWindow(new Date('2026-12-25T10:00:00+01:00')), false);  // Christmas Day (Friday)
  assert.equal(isPublicHoliday(new Date('2026-12-25T10:00:00+01:00')), true);
  assert.equal(inSendWindow(new Date('2027-01-01T10:00:00+01:00')), false);  // New Year
});

test('warm-up ramp: 5/day → 10/day at 20 clean → 15/day at 50 clean; complaint clamps back to 5', async () => {
  const fs4 = await import('node:fs'); const fp = '/tmp/agent-ops-test-data/audit.jsonl';
  const { dailyAllowance } = await import('../src/governor.mjs');
  fs4.rmSync(fp, { force: true });
  assert.equal(dailyAllowance().allowance, 5);
  const now = new Date().toISOString();
  fs4.writeFileSync(fp, Array.from({ length: 20 }, () => JSON.stringify({ action: 'sent', ts_utc: '2026-11-01T00:00:00.000Z' })).join('\n') + '\n');
  assert.equal(dailyAllowance().allowance, 10);
  fs4.writeFileSync(fp, Array.from({ length: 50 }, () => JSON.stringify({ action: 'sent', ts_utc: '2026-11-01T00:00:00.000Z' })).join('\n') + '\n');
  assert.equal(dailyAllowance().allowance, 15);
  fs4.appendFileSync(fp, JSON.stringify({ action: 'complaint', ts_utc: now }) + '\n');
  assert.equal(dailyAllowance().allowance, 5);
  fs4.rmSync(fp, { force: true });
});

test('approve --execute is governor-gated: Saturday blocked even with SMTP creds + DRY_RUN=false', async () => {
  const fs4 = await import('node:fs');
  fs4.rmSync('/tmp/agent-ops-test-data/leads.json', { force: true });
  fs4.rmSync('/tmp/agent-ops-test-data/audit.jsonl', { force: true });
  process.env.DRY_RUN = 'false'; process.env.APPROVAL_REQUIRED = 'false';
  process.env.SMTP_HOST = 'smtp.invalid'; process.env.SMTP_USER = 'u@invalid'; process.env.SMTP_PASS = 'x';
  const { loadLeads, saveLeads } = await import('../src/store.mjs');
  const leads = loadLeads();
  leads.push({ id: 'lead_govtest01', company: 'GovTest Ltd', domain: 'govtest.test', contact_email: 'ops@govtest.test', thread: [], stage: 'drafted', opted_out: false, do_not_contact: false,
    drafts: [{ id: 'govdraft1', kind: 'cold', lead_id: 'lead_govtest01', to: 'ops@govtest.test', subject: 'Your NRS exposure at GovTest', body: 'Paragraph.\n\nReply "stop" to opt out.', status: 'pending_approval', created_at: new Date().toISOString() }], created_at: new Date().toISOString() });
  saveLeads(leads);
  const { approveDraft } = await import('../src/agents/outbox.mjs');
  const r = await approveDraft('govdraft1', { execute: true, now: new Date('2026-12-05T10:00:00+01:00') }); // Saturday
  assert.equal(r.ok, false);
  assert.match(r.error, /Governor/);
  const after = loadLeads().find(l => l.id === 'lead_govtest01').drafts[0];
  assert.equal(after.status, 'pending_approval', 'no send, no state change');
  process.env.DRY_RUN = 'true'; delete process.env.APPROVAL_REQUIRED; delete process.env.SMTP_HOST; delete process.env.SMTP_USER; delete process.env.SMTP_PASS;
  fs4.rmSync('/tmp/agent-ops-test-data/leads.json', { force: true });
});

test('approve --execute cap-exhausted day blocked (5 sends today) even mid-week', async () => {
  const fs4 = await import('node:fs');
  fs4.rmSync('/tmp/agent-ops-test-data/leads.json', { force: true });
  fs4.rmSync('/tmp/agent-ops-test-data/audit.jsonl', { force: true });
  process.env.DRY_RUN = 'false'; process.env.APPROVAL_REQUIRED = 'false';
  process.env.SMTP_HOST = 'smtp.invalid'; process.env.SMTP_USER = 'u@invalid'; process.env.SMTP_PASS = 'x';
  const { loadLeads, saveLeads } = await import('../src/store.mjs');
  {
    const leads = loadLeads();
    leads.push({ id: 'lead_govtest02', company: 'GovTest2', domain: 'govtest2.test', contact_email: 'ops@govtest2.test', thread: [], stage: 'drafted', opted_out: false, do_not_contact: false,
      drafts: [{ id: 'govdraft2', kind: 'cold', lead_id: 'lead_govtest02', to: 'ops@govtest2.test', subject: 'Your NRS exposure at GovTest2', body: 'Paragraph.\n\nReply "stop" to opt out.', status: 'approved', created_at: new Date().toISOString() }], created_at: new Date().toISOString() });
    saveLeads(leads);
  }
  const today = new Date().toISOString();
  fs4.writeFileSync('/tmp/agent-ops-test-data/audit.jsonl', Array.from({ length: 5 }, () => JSON.stringify({ action: 'sent', ts_utc: today })).join('\n') + '\n');
  const now = new Date(); // real "today" (any weekday); request is in-window only on weekdays — use capability-checked in-window probe
  const { inSendWindow } = await import('../src/governor.mjs');
  const probe = inSendWindow(new Date(now)) ? now : null;
  const { approveDraft } = await import('../src/agents/outbox.mjs');
  const r = await approveDraft('govdraft2', { execute: true, now: probe || new Date('2026-12-07T10:00:00+01:00') });
  if (!probe) {
    assert.match(r.error, /Governor/); // blocked by window (Sunday runs) or cap
  } else {
    assert.equal(r.ok, false);
    assert.match(r.error, /cap reached/i);
  }
  process.env.DRY_RUN = 'true'; delete process.env.APPROVAL_REQUIRED; delete process.env.SMTP_HOST; delete process.env.SMTP_USER; delete process.env.SMTP_PASS;
  fs4.rmSync('/tmp/agent-ops-test-data/leads.json', { force: true });
  fs4.rmSync('/tmp/agent-ops-test-data/audit.jsonl', { force: true });
});
