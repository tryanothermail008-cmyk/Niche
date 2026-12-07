// Control Room tests — every button and refusal, plus the plain-words audit (guide §Quality).
// Run with: DATA_DIR=/tmp/agent-ops-cr-test node --test agent-ops/tests/control-room.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import crypto from 'node:crypto';
process.env.DATA_DIR = '/tmp/agent-ops-cr-test'; process.env.DRY_RUN = 'true'; process.env.APPROVAL_REQUIRED = 'true';

const DIR = process.env.DATA_DIR;
const wipe = () => { fs.rmSync(DIR, { recursive: true, force: true }); fs.mkdirSync(DIR, { recursive: true }); };
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const unb64u = (s) => Buffer.from(String(s), 'base64url');

// --- tiny CBOR encoder (test-side only), mirrors the decoder in auth.mjs ---
function encInt(n) { const m = n >= 0 ? 0 : 1; const v = n >= 0 ? n : -1 - n; const ib = v < 24 ? Buffer.from([m << 5 | v]) : v < 256 ? Buffer.from([m << 5 | 24, v]) : v < 65536 ? (() => { const b = Buffer.alloc(3); b[0] = m << 5 | 25; b.writeUInt16BE(v, 1); return b; })() : (() => { const b = Buffer.alloc(5); b[0] = m << 5 | 26; b.writeUInt32BE(v, 1); return b; })(); return ib; }
function enc(v) {
  if (v === null) return Buffer.from([0xf6]); if (v === false) return Buffer.from([0xf4]); if (v === true) return Buffer.from([0xf5]);
  if (Number.isInteger(v)) return encInt(v);
  if (Buffer.isBuffer(v)) { const head = v.length < 24 ? Buffer.from([0x40 | v.length]) : v.length < 256 ? Buffer.from([0x58, v.length]) : Buffer.from([0x59, v.length >> 8, v.length & 255]); return Buffer.concat([head, v]); }
  if (typeof v === 'string') { const b = Buffer.from(v, 'utf8'); const head = b.length < 24 ? Buffer.from([0x60 | b.length]) : Buffer.from([0x78, b.length]); return Buffer.concat([head, b]); }
  if (Array.isArray(v)) { const parts = [Buffer.from([0x80 | (v.length < 24 ? v.length : 0)])]; if (v.length >= 24) parts[0] = Buffer.concat([Buffer.from([0x98, v.length])]); for (const item of v) parts.push(enc(item)); return Buffer.concat(parts); }
  if (typeof v === 'object') { const entries = Object.entries(v); const parts = [entries.length < 24 ? Buffer.from([0xa0 | entries.length]) : Buffer.from([0xb8, entries.length])]; for (const [k, val] of entries) { const key = /^-?\d+$/.test(k) ? Number(k) : k; parts.push(enc(key), enc(val)); } return Buffer.concat(parts); }
  throw new Error('unsupported');
}
const sha256 = (b) => crypto.createHash('sha256').update(b).digest();
const fakeReq = () => ({ headers: { host: '127.0.0.1:8788' } });

function makeAuthenticator(rpId) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' });
  const cose = enc({ 1: 2, 3: -7, '-1': 1, '-2': unb64u(jwk.x), '-3': unb64u(jwk.y) });
  const aaguid = Buffer.alloc(16);
  const credId = crypto.randomBytes(24);
  const rpIdHash = sha256(Buffer.from(rpId));
  const flags = 0x01 | 0x04 | 0x40;
  const attested = Buffer.concat([aaguid, (() => { const b = Buffer.alloc(2); b.writeUInt16BE(credId.length); return b; })(), credId, cose]);
  const authDataFor = (counter) => { const sc = Buffer.alloc(4); sc.writeUInt32BE(counter); return Buffer.concat([rpIdHash, Buffer.from([flags]), sc, attested]); };
  return { authDataFor, credId, jwk, privateKey };
}

test('CBOR decoder round-trips a hand-encoded attestation object', async () => {
  wipe();
  const { cborDecode } = await import('../src/control-room/auth.mjs');
  const authData = Buffer.from('00'.repeat(60), 'hex');
  const buf = enc({ fmt: 'none', attStmt: {}, authData });
  const { value } = cborDecode(buf);
  assert.equal(value.fmt, 'none');
  assert.ok(Buffer.from(value.authData).equals(authData));
});

test('full passkey enrolment + sign-in round trip, and counter-replay refusal', async () => {
  wipe();
  const authn = await import('../src/control-room/auth.mjs');
  const ORIGIN = 'http://127.0.0.1:8788';
  // enrol (first visit only)
  assert.equal(authn.enrolled(), false);
  const opts = authn.registerOptions(ORIGIN);
  const { authDataFor, credId, jwk, privateKey } = makeAuthenticator('127.0.0.1');
  const regAuthData = authDataFor(0);
  const cd = JSON.stringify({ type: 'webauthn.create', challenge: opts.challenge, origin: ORIGIN });
  const attObj = enc({ fmt: 'none', attStmt: {}, authData: regAuthData });
  const enr = authn.verifyRegister(ORIGIN, { id: b64u(credId), clientDataJSON: b64u(cd), attestationObject: b64u(attObj), name: 'Founder passkey' }, fakeReq());
  assert.equal(enr.ok, true);
  assert.equal(authn.enrolled(), true);
  assert.throws(() => authn.registerOptions(ORIGIN), /enrolment is closed/i);
  // sign in
  const loginAuthData = authDataFor(1);
  const lo = authn.loginOptions(ORIGIN);
  const cd2 = JSON.stringify({ type: 'webauthn.get', challenge: lo.challenge, origin: ORIGIN });
  const signed = Buffer.concat([loginAuthData, sha256(Buffer.from(cd2))]);
  const sig = crypto.sign('SHA256', signed, privateKey);
  const res = authn.verifyLogin(ORIGIN, { id: b64u(credId), clientDataJSON: b64u(cd2), authenticatorData: b64u(loginAuthData), signature: b64u(sig) }, fakeReq());
  assert.equal(res.ok, true);
  // same authenticator, same counter → replay refused
  const lo2 = authn.loginOptions(ORIGIN);
  const cd3 = JSON.stringify({ type: 'webauthn.get', challenge: lo2.challenge, origin: ORIGIN });
  const signed3 = Buffer.concat([loginAuthData, sha256(Buffer.from(cd3))]);
  const sig3 = crypto.sign('SHA256', signed3, privateKey);
  assert.throws(() => authn.verifyLogin(ORIGIN, { id: b64u(credId), clientDataJSON: b64u(cd3), authenticatorData: b64u(loginAuthData), signature: b64u(sig3) }, fakeReq()), /sign counter/i);
  // tampered challenge → refused
  const lo3 = authn.loginOptions(ORIGIN);
  const cdEvil = JSON.stringify({ type: 'webauthn.get', challenge: 'A'.repeat(43), origin: ORIGIN });
  const sigEvil = crypto.sign('SHA256', Buffer.concat([authDataFor(2), sha256(Buffer.from(cdEvil))]), privateKey);
  assert.throws(() => authn.verifyLogin(ORIGIN, { id: b64u(credId), clientDataJSON: b64u(cdEvil), authenticatorData: b64u(authDataFor(2)), signature: b64u(sigEvil) }, fakeReq()), /challenge/i);
});

test('pause stops sending; resume is refused without the tick; cleared with it', async () => {
  wipe();
  const { assertGovernorOk } = await import('../src/governor.mjs');
  const { isPaused } = await import('../src/state.mjs');
  const actions = await import('../src/control-room/actions.mjs');
  actions.pauseEverything('founder');
  const gov = assertGovernorOk();
  assert.equal(gov.ok, false);
  assert.match(String(gov.reason || ''), /pause/i);
  assert.throws(() => actions.resumeSending('founder', false, 'test pause'), /tick/i);
  assert.throws(() => actions.resumeSending('', true, 'x'), /name/i);
  actions.resumeSending('founder', true, 'test pause');
  assert.equal(isPaused(), false);
});

test('editing is allowed only on pending drafts; saving does not bypass checks', async () => {
  wipe();
  const leadsPath = DIR + '/leads.json';
  const lead = { id: 'lead_cr1', company: 'Test Co', domain: 'test.example', contact_email: 'finance@test.example', stage: 'drafted', opted_out: false, do_not_contact: false, dossier: { facts: ['Turnover ₦900,000,000'] },
    drafts: [
      { id: 'd_cr1', to: 'finance@test.example', subject: 'Rope', body: 'Body one.\n\nReply "stop" to opt out.\n\nITECH Groups Nigeria', kind: 'cold', status: 'pending_approval', created_at: new Date().toISOString() },
      { id: 'd_sent1', to: 'finance@test.example', subject: 'Already gone', body: 'Sent body.', kind: 'cold', status: 'sent', created_at: new Date().toISOString() }], thread: [] };
  fs.writeFileSync(leadsPath, JSON.stringify([lead]));
  const actions = await import('../src/control-room/actions.mjs');
  const okR = actions.editDraft('d_cr1', { subject: 'Better subject', body: 'Short body.\n\nReply "stop" to opt out.\n\nITECH Groups Nigeria' }, 'founder');
  assert.equal(okR.draft.subject, 'Better subject');
  assert.throws(() => actions.editDraft('d_sent1', { subject: 'X', body: 'Y' }, 'founder'), /waiting for approval/i);
});

test('do-not-contact from a reply marks the company, cancels pending drafts, blocks future sends', async () => {
  wipe();
  const lead = { id: 'lead_cr2', company: 'Stop Co', domain: 'stop.example', contact_email: 'cfo@stop.example', stage: 'sent', opted_out: false, do_not_contact: false, dossier: { facts: [] },
    drafts: [{ id: 'd_cr2', to: 'cfo@stop.example', subject: 's', body: 'b', kind: 'bump', status: 'pending_approval', created_at: new Date().toISOString() }], thread: [{ direction: 'in', at: new Date().toISOString(), body: 'please stop' }] };
  fs.writeFileSync(DIR + '/leads.json', JSON.stringify([lead]));
  const actions = await import('../src/control-room/actions.mjs');
  const { isSuppressed } = await import('../src/suppression.mjs');
  actions.addToDoNotContact('lead_cr2', 'founder');
  const after = JSON.parse(fs.readFileSync(DIR + '/leads.json', 'utf8'))[0];
  assert.equal(after.opted_out, true);
  assert.equal(after.drafts[0].status, 'cancelled_optout');
  assert.equal(isSuppressed({ email: 'cfo@stop.example' }).suppressed, true);
  assert.equal(isSuppressed({ company: 'Stop Co' }).suppressed, true);
});

test('plain-words audit: no technical term appears on any screen', async () => {
  wipe();
  const { BANNED_TERMS } = await import('../src/control-room/labels.mjs');
  const pages = await import('../src/control-room/pages.mjs');
  const today = { status: 'green', paused: false, pauseReason: null, mode: 'practice', level: 1, sendsOpen: true, numbers: { sent: 0, allowance: 5, replies: 0, undeliverable: 0, optOuts: 0 }, health: { mailbox: { ok: true, ageMin: 2 }, agents: { ok: true, ageMin: 2 }, lastCheckMin: 2 }, needsYou: [], needsYouTotal: 0 };
  const approveDrafts = [{ id: 'x1', lead: 'Golden Co', to: 'cfo@golden.test', subject: 'Your VAT position', body: 'Body text.\n\nReply "stop" to opt out.\n\nITECH Groups Nigeria, 12 Broad Street, Lagos', kind: 'cold', icp: 72, verdict: { ok: true, problems: [] }, sourceFacts: ['Sector: healthcare'] }];
  const replies = [{ leadId: 'l1', company: 'Golden Co', index: 0, at: new Date().toISOString(), subject: 'Re: Your NRS exposure', body: 'We would like a call.', cls: 'meeting', labelKey: 'replyWantsCall', handled: false, rank: 2, from: '' }];
  const editDraft = { id: 'x1', subject: 's', body: 'b' };
  const pagesHtml = {
    today: pages.pageToday(today),
    approve: pages.pageApprove(approveDrafts, true),
    replies: pages.pageReplies(replies, true),
    more: pages.pageMore('practice'),
    edit: pages.pageEdit(editDraft, true),
    login: pages.pageLogin({ enrolled: true }),
  };
  for (const [name, html] of Object.entries(pagesHtml)) {
    const lower = html.toLowerCase();
    for (const term of BANNED_TERMS) assert.equal(lower.includes(term.toLowerCase()), false, `screen "${name}" contains banned term "${term}"`);
    for (const forbidden of ['raise the limit', 'change the limit', 'disable safety', 'switch off practice', 'edit past records', 'turn off the safety', 'send outside sending hours', 'delete the record']) {
      assert.equal(lower.includes(forbidden), false, `screen "${name}" offers forbidden capability: "${forbidden}"`);
    }
  }
});

// ---------- Phase 2: Safety view ----------
test('Safety screen uses plain words only (banned-term audit extends to Safety)', async () => {
  wipe();
  const { BANNED_TERMS } = await import('../src/control-room/labels.mjs');
  const pages = await import('../src/control-room/pages.mjs');
  const { safetyModel } = await import('../src/control-room/state.mjs');
  const html = pages.pageSafety(safetyModel(), true);
  const lower = html.toLowerCase();
  for (const term of BANNED_TERMS) assert.equal(lower.includes(term.toLowerCase()), false, `Safety screen contains banned term "${term}"`);
  for (const forbidden of ['raise the limit', 'change the limit', 'disable safety', 'switch off practice', 'turn off the safety', 'delete the record']) assert.equal(lower.includes(forbidden), false, `Safety screen offers forbidden capability: "${forbidden}"`);
  assert.ok(lower.includes('do-not-contact list'), 'Safety names the do-not-contact list');
});

test('A test opt-out appears on the Safety screen instantly', async () => {
  wipe();
  const { recordOptout } = await import('../src/suppression.mjs');
  const { safetyModel } = await import('../src/control-room/state.mjs');
  assert.equal(safetyModel().suppressions.length, 0, `unexpected: ${JSON.stringify(safetyModel().suppressions)}`);
  recordOptout({ email: 'stop@testco.test', company: 'TestCo', source: 'reply' });
  const m = safetyModel();
  // An opt-out holds the person AND their company until the founder lifts it → 2 entries.
  assert.equal(m.suppressions.length, 2);
  const person = m.suppressions.find(x => x.scope === 'address');
  assert.equal(person.value, 'stop@testco.test');
  assert.equal(person.reason, 'optout');
  assert.ok(m.suppressions.some(x => x.scope === 'company'), 'company hold is visible too');
});

test('A test send to an opted-out address is refused, and the refusal shows under blocked actions', async () => {
  wipe();
  const { recordOptout } = await import('../src/suppression.mjs');
  const { saveLeads, loadLeads } = await import('../src/store.mjs');
  const { approveDraft } = await import('../src/agents/outbox.mjs');
  const { safetyModel } = await import('../src/control-room/state.mjs');
  recordOptout({ email: 'cfo@blockedco.test', company: 'BlockedCo' });
  saveLeads([{
    id: 'L-block', company: 'BlockedCo', domain: 'blockedco.test', contact_email: 'cfo@blockedco.test', stage: 'drafted',
    dossier: { facts: ['Sector: healthcare'] }, thread: [],
    drafts: [{ id: 'D-block', leadId: 'L-block', to: 'cfo@blockedco.test', subject: 'Your VAT position', kind: 'cold', status: 'pending', body: 'Hello there.\n\nReply "stop" to opt out.\n\nITECH Groups Nigeria, 12 Broad Street, Lagos' }],
  }]);
  const r = await approveDraft('D-block', { execute: true });
  assert.equal(r.ok, false, 'guarded send must refuse an opted-out recipient');
  assert.ok((r.problems || []).some(p => /suppress|opt/i.test(p)), `refusal should name the do-not-contact reason, got: ${JSON.stringify(r.problems)}`);
  const lead = loadLeads()[0];
  assert.equal(lead.drafts[0].status, 'pending', 'nothing was sent; draft left untouched');
  const blocked = safetyModel().blocked;
  assert.ok(blocked.length >= 1, 'the refusal is recorded and visible on the Safety screen');
  assert.ok(blocked[0].text.length > 0 && !/suppress\(scope/i.test(blocked[0].detail), 'blocked detail is plain words');
});

test('Do-not-contact removal needs a typed written-permission note, and is recorded', async () => {
  wipe();
  const { addSuppression, listSuppressions } = await import('../src/suppression.mjs');
  const actions = await import('../src/control-room/actions.mjs');
  const { entry: e } = addSuppression({ scope: 'address', value: 'x@keepme.test', reason: 'optout' });
  assert.throws(() => actions.removeFromDoNotContact(e.id, '', 'founder'), /written permission/);
  assert.throws(() => actions.removeFromDoNotContact(e.id, 'ok', 'founder'), /written permission/);
  assert.throws(() => actions.removeFromDoNotContact(e.id, 'Their email of 3 Dec: "yes you may contact me again"', ''), /founder/);
  assert.equal(listSuppressions().length, 1, 'refusals leave the entry in place');
  const r = actions.removeFromDoNotContact(e.id, 'Their email of 3 Dec: "yes you may contact me again"', 'founder');
  assert.equal(r.removed, true);
  assert.equal(listSuppressions().length, 0);
});

test('Adding to the do-not-contact list blocks a send immediately', async () => {
  wipe();
  const actions = await import('../src/control-room/actions.mjs');
  const { isSuppressed } = await import('../src/suppression.mjs');
  const { safetyModel } = await import('../src/control-room/state.mjs');
  assert.throws(() => actions.addDoNotContactEntry({ email: 'not-an-email' }, 'founder'), /does not look right/);
  assert.throws(() => actions.addDoNotContactEntry({}, 'founder'), /Give an email/);
  actions.addDoNotContactEntry({ email: 'Bad@TestCo.test', company: 'TestCo' }, 'founder');
  assert.equal(isSuppressed({ email: 'bad@testco.test' }).suppressed, true);
  const list = safetyModel().suppressions;
  assert.equal(list.length, 2, 'both the person and the company appear on the list');
  assert.ok(list.some(x => x.scope === 'company' && x.value === 'testco'));
});

test('alerts-test reports delivered:"webhook" only on a real 2xx, and log_only otherwise', async () => {
  wipe();
  const http = await import('node:http');
  const { alert } = await import('../src/alert.mjs');
  delete process.env.ALERT_WEBHOOK_URL;
  const off = await alert({ severity: 'low', summary: 'TEST alert — harmless', lines: ['wiring test'], source: 'control-room-test' });
  assert.equal(off.delivered, 'log_only', 'with no channel configured nothing may claim delivery');

  let seen = null;
  const srv = http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => { seen = b; res.writeHead(200).end('ok'); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  process.env.ALERT_WEBHOOK_URL = `http://127.0.0.1:${srv.address().port}/hook`;
  const on = await alert({ severity: 'low', summary: 'TEST alert — harmless', lines: ['wiring test'], source: 'control-room-test' });
  await new Promise(r => srv.close(r));
  assert.equal(on.delivered, 'webhook', 'a real 200 from the bridge reports delivered');
  assert.match(String(seen), /TEST alert/, 'the bridge actually received the text');

  process.env.ALERT_WEBHOOK_URL = 'http://127.0.0.1:9/nowhere';
  const bad = await alert({ severity: 'low', summary: 'TEST alert — harmless', lines: ['wiring test'], source: 'control-room-test' });
  assert.notEqual(bad.delivered, 'webhook', 'an unreachable bridge never reports delivered');
  assert.match(String(bad.delivered), /webhook_failed|webhook_http_/, `got ${bad.delivered}`);
  delete process.env.ALERT_WEBHOOK_URL;
});
