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
  assert.match(gate.reason, /AUTOPILOT_SEND/);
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
