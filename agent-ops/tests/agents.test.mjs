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

test('autopilot daily cap counts only today\'s sends', async () => {
  const { sendsToday } = await import('../src/agents/autopilot.mjs');
  const now = new Date();
  const today = now.toISOString();
  const n = sendsToday([
    { kind: 'autopilot.sent', at: today },
    { kind: 'outbox.sent', at: today },
    { kind: 'autopilot.sent', at: '2020-01-01T00:00:00.000Z' },
    { kind: 'copywriter.run', at: today }
  ], now);
  assert.equal(n, 2);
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
