// Control Room passkey (WebAuthn) login — private access only.
// Design: zero dependencies, node:crypto only. Passkeys are the only credential.
// - First-run enrolment happens via the screen when NO passkey exists yet; afterwards
//   registration requires a live founder session. CLI `control-room-auth-reset` wipes the
//   enrolment (on the machine only) when the passkey is lost — web can never reset it.
// - Sessions are random 256-bit tokens, kept in memory only: a server restart logs
//   everyone out (automatic logout). Session lifetime 8h, cookie HttpOnly + SameSite=Strict.
// - Every failed attempt is counted; 5 failures in 10 minutes locks the login for 5 minutes.
// - Every successful/failed sign-in and every protected action is written to the audit log
//   by the server layer.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { config } from '../config.mjs';
const url = (o) => new URL(o);

const AUTH_FILE = () => path.join(config.dataDir, 'control-room-auth.json');
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const unb64u = (s) => Buffer.from(String(s || ''), 'base64url');
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const sessions = new Map();      // token -> { expires, created }
const challenges = new Map();    // challenge -> { expires, purpose }
const failures = [];             // timestamps of failed attempts

const loadStore = () => { try { return JSON.parse(fs.readFileSync(AUTH_FILE(), 'utf8')); } catch { return { credentials: [] }; } };
const saveStore = (d) => { const fp = AUTH_FILE(); const tmp = fp + '.tmp'; fs.mkdirSync(path.dirname(fp), { recursive: true }); fs.writeFileSync(tmp, JSON.stringify(d, null, 2)); fs.renameSync(tmp, fp); };
export const enrolled = () => loadStore().credentials.length > 0;
export function resetEnrollment() { try { fs.unlinkSync(AUTH_FILE()); } catch {} sessions.clear(); return { ok: true }; }

// ---------- minimal CBOR decoder (major types 0,1,2,3,4,5,7-simple/float) ----------
export function cborDecode(buf, offset = 0) {
  const head = buf[offset]; const major = head >> 5, info = head & 0x1f;
  const readLen = () => {
    if (info < 24) return { len: info, next: offset + 1 };
    if (info === 24) return { len: buf[offset + 1], next: offset + 2 };
    if (info === 25) return { len: buf.readUInt16BE(offset + 1), next: offset + 3 };
    if (info === 26) return { len: buf.readUInt32BE(offset + 1), next: offset + 5 };
    if (info === 27) return { len: Number(buf.readBigUInt64BE(offset + 1)), next: offset + 9 };
    throw new Error('indefinite-length CBOR not supported');
  };
  const { len, next } = readLen();
  switch (major) {
    case 0: return { value: len, next };
    case 1: return { value: -1 - len, next };
    case 2: return { value: buf.subarray(next, next + len), next: next + len };
    case 3: return { value: buf.subarray(next, next + len).toString('utf8'), next: next + len };
    case 4: { const arr = []; let p = next; for (let i = 0; i < len; i++) { const r = cborDecode(buf, p); arr.push(r.value); p = r.next; } return { value: arr, next: p }; }
    case 5: { const map = {}; let p = next; for (let i = 0; i < len; i++) { const k = cborDecode(buf, p); const v = cborDecode(buf, k.next); map[typeof k.value === 'number' ? k.value : String(k.value)] = v.value; p = v.next; } return { value: map, next: p }; }
    case 7: return { value: info === 20 ? false : info === 21 ? true : info === 22 ? null : undefined, next };
    default: throw new Error(`CBOR major type ${major} not supported`);
  }
}

// ---------- authenticator data ----------
const CRVS = { 1: 'P-256', 2: 'P-384', 3: 'P-521' };
export function parseAuthData(authData) {
  if (!Buffer.isBuffer(authData)) authData = Buffer.from(authData);
  if (authData.length < 37) throw new Error('authenticator data too short');
  const rpIdHash = authData.subarray(0, 32);
  const flags = authData[32];
  const signCount = authData.readUInt32BE(33);
  const out = { rpIdHash, flags, signCount, userPresent: !!(flags & 0x01), userVerified: !!(flags & 0x04), attested: !!(flags & 0x40), extensions: !!(flags & 0x80) };
  if (out.attested) {
    const credIdLen = authData.readUInt16BE(53);
    const credId = authData.subarray(55, 55 + credIdLen);
    const cose = cborDecode(authData, 55 + credIdLen);
    out.credentialId = credId; out.publicKey = cose.value; out.nextOffset = cose.next;
  }
  return out;
}

export function coseToJwk(cose) {
  const kty = cose[1]; const crv = cose[-1]; const x = cose[-2]; const y = cose[-3];
  if (kty !== 2) throw new Error('only EC2 keys supported (P-256)');
  if (!CRVS[crv]) throw new Error('unsupported curve');
  if (!Buffer.isBuffer(x) || !Buffer.isBuffer(y)) throw new Error('malformed COSE key');
  return { kty: 'EC', crv: CRVS[crv], x: b64u(x), y: b64u(y) };
}

// ---------- challenges ----------
function newChallenge(purpose) { const ch = b64u(crypto.randomBytes(32)); challenges.set(ch, { expires: Date.now() + CHALLENGE_TTL_MS, purpose }); return ch; }
function takeChallenge(ch, purpose) { const r = challenges.get(ch); challenges.delete(ch); if (!r || r.purpose !== purpose || r.expires < Date.now()) throw new Error('challenge expired — start again'); return r; }
const lockedOut = () => { const t = Date.now() - 10 * 60 * 1000; const recent = failures.filter(x => x > t); return recent.length >= 5; };

export function registerOptions(origin) {
  if (enrolled()) throw new Error('a passkey is already enrolled — enrolment is closed');
  const u = url(origin);
  return { challenge: newChallenge('create'), rp: { name: 'TaxOps Control Room', id: u.hostname }, user: { id: b64u(crypto.randomBytes(16)), name: 'founder', displayName: 'Founder' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }], attestation: 'none', timeout: 60000, authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred' } };
}
export function loginOptions(origin) {
  if (lockedOut()) throw new Error('too many failed attempts — wait 5 minutes and try again');
  const u = url(origin); const store = loadStore();
  return { challenge: newChallenge('get'), rpId: u.hostname, allowCredentials: store.credentials.map(c => ({ type: 'public-key', id: c.id })), timeout: 60000, userVerification: 'preferred' };
}
const expectedOrigin = (origin, req) => origin || `http://${req.headers.host}`;
const clientData = (b64) => { const cd = JSON.parse(unb64u(b64).toString('utf8')); return cd; };
const sha256 = (b) => crypto.createHash('sha256').update(b).digest();

export function verifyRegister(origin, body, req) {
  const cd = clientData(body.clientDataJSON);
  if (cd.type !== 'webauthn.create') throw new Error('wrong ceremony type');
  takeChallenge(cd.challenge, 'create');
  if (cd.origin !== expectedOrigin(origin, req)) throw new Error('origin mismatch');
  const att = cborDecode(unb64u(body.attestationObject)).value;
  const authData = Buffer.from(att.authData);
  const parsed = parseAuthData(authData);
  if (!parsed.attested || !parsed.userPresent) throw new Error('authenticator did not attest this device');
  if (!crypto.createHash('sha256').update(url(expectedOrigin(origin, req)).hostname).digest().equals(parsed.rpIdHash)) throw new Error('relying-party mismatch');
  const jwk = coseToJwk(parsed.publicKey);
  const store = loadStore();
  const cred = { id: b64u(parsed.credentialId), publicKeyJwk: jwk, signCount: parsed.signCount, created_at: new Date().toISOString(), name: String(body.name || 'Founder passkey').slice(0, 60) };
  store.credentials.push(cred); saveStore(store);
  return { ok: true, credentialId: cred.id };
}

// Exported for tests: pure assertion verification.
export function verifyAssertion(cred, { authenticatorData, clientDataJSON, signature }, { origin, rpId, challenge }) {
  const authDataBuf = Buffer.isBuffer(authenticatorData) ? authenticatorData : unb64u(authenticatorData);
  const sigBuf = Buffer.isBuffer(signature) ? signature : unb64u(signature);
  const clientDataString = Buffer.isBuffer(clientDataJSON) ? clientDataJSON.toString('base64url') : clientDataJSON;
  const cd = clientData(clientDataString);
  if (cd.type !== 'webauthn.get') throw new Error('wrong ceremony type');
  if (cd.challenge !== challenge) throw new Error('challenge mismatch');
  if (cd.origin !== origin) throw new Error('origin mismatch');
  const authData = authDataBuf;
  const parsed = parseAuthData(authData);
  if (!parsed.userPresent) throw new Error('user presence missing');
  if (!sha256(Buffer.from(rpId)).equals(parsed.rpIdHash)) throw new Error('relying-party mismatch');
  if ((parsed.signCount > 0 || (cred.signCount || 0) > 0) && parsed.signCount <= (cred.signCount || 0)) throw new Error('sign counter did not advance — possible cloned authenticator');
  const publicKey = crypto.createPublicKey({ key: cred.publicKeyJwk, format: 'jwk' });
  const signed = Buffer.concat([authData, sha256(Buffer.from(clientDataString, 'base64url'))]);
  const ok = crypto.createVerify('SHA256').update(signed).verify(publicKey, sigBuf);
  if (!ok) throw new Error('signature verification failed');
  return { ok: true, signCount: parsed.signCount };
}

export function verifyLogin(origin, body, req) {
  try {
    const cd = clientData(body.clientDataJSON);
    const store = loadStore();
    const cred = store.credentials.find(c => c.id === body.id);
    if (!cred) throw new Error('unknown passkey');
    const challenge = cd.challenge;
    takeChallenge(challenge, 'get'); // single-use, 5-minute TTL, purpose-checked
    const r = verifyAssertion(cred, { authenticatorData: body.authenticatorData, clientDataJSON: body.clientDataJSON, signature: body.signature }, { origin: expectedOrigin(origin, req), rpId: url(expectedOrigin(origin, req)).hostname, challenge });
    cred.signCount = r.signCount; saveStore(store);
    failures.length = 0;
    return createSession();
  } catch (e) {
    failures.push(Date.now());
    throw e;
  }
}

// ---------- sessions ----------
export function createSession() { const token = b64u(crypto.randomBytes(32)); sessions.set(token, { expires: Date.now() + SESSION_TTL_MS, created: Date.now() }); return { ok: true, token, maxAgeSec: Math.floor(SESSION_TTL_MS / 1000) }; }
export function sessionValid(token) { const s = sessions.get(token); if (!s) return false; if (s.expires < Date.now()) { sessions.delete(token); return false; } return true; }
export function destroySession(token) { sessions.delete(token); }
