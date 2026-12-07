// TaxOps Control Room — private, local-only, passkey-gated. Phase 1 ("Minimal room").
//   node agent-ops/src/control-room/server.mjs     (127.0.0.1:8788)
// NON-NEGOTIABLES (docs/control-room-guide.md):
//   - Loopback only. Non-loopback bind is REFUSED — the room never faces the public internet.
//   - Passkey login (WebAuthn), automatic logout (8h, in-memory sessions), every click audited.
//   - Inbound email is shown as escaped plain text; any instructions inside it are data only.
//   - DRY_RUN untouched. No deploy. No client data beyond what the system already holds locally.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { config } from '../config.mjs';
import { audit } from '../audit.mjs';
import { loadLeads } from '../store.mjs';
import { getState } from '../state.mjs';
import * as authn from './auth.mjs';
import * as actions from './actions.mjs';
import { pageToday, pageApprove, pageEdit, pageReplies, pageMore, pageSafety, pageLogin } from './pages.mjs';
import { todayModel, pendingDraftsModel, repliesModel, safetyModel } from './state.mjs';
import { esc } from './util.mjs';

const HOST = process.env.CONTROL_ROOM_HOST || '127.0.0.1';
const PORT = Number(process.env.CONTROL_ROOM_PORT || 8788);
if (!/^(127\.|localhost$|::1$)/.test(HOST)) { console.error('Control Room refuses to bind', HOST, '— loopback only. Never exposed to the public internet (docs/control-room-guide.md).'); process.exit(1); }
const ORIGIN = process.env.CONTROL_ROOM_ORIGIN || `http://127.0.0.1:${PORT}`;
const cookieName = 'cr_session';
const practice = config.dryRun;

const cookie = (req, name) => { const m = new RegExp('(?:^|;\\s*)' + name + '=([^;]+)').exec(req.headers.cookie || ''); return m ? decodeURIComponent(m[1]) : null; };
const sessionOk = (req) => authn.sessionValid(cookie(req, cookieName));
const headers = (extra = {}) => ({ 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'self'", ...extra });
const sendHtml = (res, code, html, extra) => { res.writeHead(code, headers(extra)); res.end(html); };
const json = (res, code, obj, extra) => { res.writeHead(code, headers({ 'content-type': 'application/json', ...extra })); res.end(JSON.stringify(obj)); };
const clickAudit = (action, target, ok) => { try { audit({ agent: 'control-room', action: `click:${action}`, target: String(target || 'system').slice(0, 120), output: ok ? 'ok' : 'refused', ruleChecks: { passed: [], failed: [] }, approval: { status: 'founder', approver: 'founder' } }); } catch {} };
async function body(req, limit = 262144) { return new Promise((resolve, reject) => { let n = 0; const chunks = []; req.on('data', c => { n += c.length; if (n > limit) { reject(new Error('body too large')); req.destroy(); return; } chunks.push(c); }); req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8'))); req.on('error', reject); }); }
const hasCrHeader = (req) => String(req.headers['x-cr-request'] || '') === '1';

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, ORIGIN);
    const pathName = u.pathname;

    // ---------- open routes (login) ----------
    if (pathName === '/login' && req.method === 'GET') return sendHtml(res, 200, pageLogin({ enrolled: authn.enrolled() }));
    if (pathName === '/auth/options' && req.method === 'GET') {
      if (!hasCrHeader(req)) return json(res, 403, { error: 'missing request header' });
      try { const mode = u.searchParams.get('mode'); return json(res, 200, mode === 'enroll' && !authn.enrolled() ? authn.registerOptions(ORIGIN) : authn.loginOptions(ORIGIN)); }
      catch (e) { return json(res, 400, { error: String(e.message || e) }); }
    }
    if (pathName === '/auth/enroll-verify' && req.method === 'POST') {
      if (!hasCrHeader(req)) return json(res, 403, { error: 'missing request header' });
      if (authn.enrolled()) return json(res, 403, { error: 'enrolment is closed — a passkey is already registered' });
      const b = JSON.parse(await body(req) || '{}');
      try { authn.verifyRegister(ORIGIN, b, req); const s = authn.createSession(); clickAudit('enroll', 'device', true); return json(res, 200, { ok: true }, { 'set-cookie': `${cookieName}=${s.token}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${s.maxAgeSec}` }); }
      catch (e) { clickAudit('enroll', 'device', false); return json(res, 400, { error: String(e.message || e) }); }
    }
    if (pathName === '/auth/login-verify' && req.method === 'POST') {
      if (!hasCrHeader(req)) return json(res, 403, { error: 'missing request header' });
      const b = JSON.parse(await body(req) || '{}');
      try { const s = authn.verifyLogin(ORIGIN, b, req); clickAudit('login', 'device', true); return json(res, 200, { ok: true }, { 'set-cookie': `${cookieName}=${s.token}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${s.maxAgeSec}` }); }
      catch (e) { clickAudit('login', 'device', false); return json(res, 401, { error: String(e.message || e) }); }
    }
    if (pathName === '/auth/logout' && req.method === 'POST') {
      authn.destroySession(cookie(req, cookieName));
      return json(res, 200, { ok: true }, { 'set-cookie': `${cookieName}=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0` });
    }

    // ---------- everything else requires the passkey session ----------
    if (!sessionOk(req)) {
      if (req.method === 'GET') { res.writeHead(302, { location: '/login', 'cache-control': 'no-store' }); return res.end(); }
      return json(res, 401, { error: 'sign in first' });
    }

    if (req.method === 'GET' && pathName === '/') return sendHtml(res, 200, pageToday(todayModel()), {});
    if (req.method === 'GET' && pathName === '/approve') return sendHtml(res, 200, pageApprove(await pendingDraftsModel(), practice));
    if (req.method === 'GET' && pathName === '/replies') return sendHtml(res, 200, pageReplies(repliesModel(), practice));
    if (req.method === 'GET' && pathName === '/more') return sendHtml(res, 200, pageMore(practice ? 'practice' : 'live'));
    if (req.method === 'GET' && pathName === '/safety') return sendHtml(res, 200, pageSafety(safetyModel(), practice));
    if (req.method === 'GET' && pathName.startsWith('/approve/edit/')) {
      const id = decodeURIComponent(pathName.slice('/approve/edit/'.length));
      const leads = loadLeads(); const lead = leads.find(l => (l.drafts || []).some(d => d.id === id));
      const d = lead && lead.drafts.find(d => d.id === id);
      if (!d || d.status !== 'pending_approval') return sendHtml(res, 404, '<p style="padding:2rem;font-family:system-ui">That email is not waiting for approval any more. <a href="/approve">Back</a></p>');
      return sendHtml(res, 200, pageEdit(d, practice));
    }

    // ---------- actions (all guarded; all audited) ----------
    if (req.method === 'POST' && pathName.startsWith('/action/')) {
      if (!hasCrHeader(req) && pathName !== '/action/edit') return json(res, 403, { error: 'missing request header' });
      const raw = await body(req);
      const isForm = String(req.headers['content-type'] || '').includes('x-www-form-urlencoded');
      const b = isForm ? Object.fromEntries(new URLSearchParams(raw)) : JSON.parse(raw || '{}');
      const ok = (obj) => json(res, 200, obj);
      try {
        if (pathName === '/action/pause') { const r = actions.pauseEverything(b.by || 'founder', b.reason); clickAudit('pause', 'system', true); return ok({ ok: true, paused: r.on === true || true }); }
        if (pathName === '/action/resume') { const st = getState(); const r = actions.resumeSending(b.by || 'founder', b.tickChecked === true || b.tickChecked === 'true' || b.tickChecked === 'on', st.pause.reason); clickAudit('resume', 'system', true); return ok(r); }
        if (pathName === '/action/send') { const r = await actions.sendEmail(String(b.id), b.by || 'founder'); clickAudit('send', b.id, r.ok); return ok(r); }
        if (pathName === '/action/reject') { const r = actions.rejectEmail(String(b.id), b.reason, b.by || 'founder'); clickAudit('reject', b.id, r.ok); return ok(r); }
        if (pathName === '/action/edit') {
          const r = actions.editDraft(String(b.id), { subject: b.subject, body: b.body }, b.by || 'founder');
          clickAudit('edit', b.id, true);
          res.writeHead(303, { location: '/approve', 'cache-control': 'no-store' }); return res.end();
        }
        if (pathName === '/action/draft-answers') { const r = await actions.draftAnswersNow(b.by || 'founder'); clickAudit('draft_answers', 'pipeline', true); return ok(r); }
        if (pathName === '/action/reply-done') { const r = actions.markReplyDone(String(b.leadId), Number(b.index), b.by || 'founder'); clickAudit('reply_done', b.leadId, true); return ok(r); }
        if (pathName === '/action/do-not-contact') { const r = actions.addToDoNotContact(String(b.leadId), b.by || 'founder'); clickAudit('do_not_contact', b.leadId, true); return ok(r); }
        if (pathName === '/action/alert-ack') { const r = actions.ackAlertNow(String(b.id), b.by || 'founder'); clickAudit('alert_ack', b.id, true); return ok(r); }
        if (pathName === '/action/do-not-contact-remove') { const r = actions.removeFromDoNotContact(String(b.id), b.note, b.by || 'founder'); clickAudit('dnc_remove', b.id, true); return ok(r); }
        if (pathName === '/action/do-not-contact-add') { const r = actions.addDoNotContactEntry({ email: b.email, company: b.company, domain: b.domain }, b.by || 'founder'); clickAudit('dnc_add', String(b.email || b.company || b.domain), true); return ok(r); }
        if (pathName === '/action/check-identity') { const r = await actions.runIdentityCheck(b.by || 'founder'); clickAudit('identity_check', 'sender', r.ok === true); return ok(r); }
        return json(res, 404, { error: 'unknown action' });
      } catch (e) {
        clickAudit(pathName.slice('/action/'.length), b && b.id, false);
        return json(res, 400, { error: String(e.message || e) });
      }
    }
    res.writeHead(404, headers()); res.end('<p style="padding:2rem;font-family:system-ui">Nothing here. <a href="/">Back to Today</a></p>');
  } catch (e) {
    json(res, 500, { error: String(e && e.message || e) });
  }
});
server.listen(PORT, HOST, () => {
  console.log(`TaxOps Control Room on http://${HOST}:${PORT}  (loopback only, passkey required, practice mode: ${practice ? 'ON' : 'OFF'})`);
});
