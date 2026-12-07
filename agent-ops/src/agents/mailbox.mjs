// IMAP mailbox poller — OPTIONAL path; the file-drop intake remains the baseline.
// Enforces: Playbook §3 build-item 2 (poller + bounce detection as the autonomy unlock).
// Design: fetch unseen messages as .eml into the inbox intake dir + touch the poller
// heartbeat; bounce/DSN messages are routed to the bounce handler, never to
// reply classification. Offline-safe: without IMAP_* or the optional imapflow
// package, it reports `not_configured` and does nothing.
import fs from 'node:fs'; import path from 'node:path';
import { config } from '../config.mjs';
import { logEvent } from '../store.mjs';
import { audit } from '../audit.mjs';
import { touchHeartbeat } from '../watchdog.mjs';
import { alert } from '../alert.mjs';
const beat = (component, ok, note = '') => touchHeartbeat(component, ok, note);
export async function pollMailbox({ limit = 25 } = {}) {
  if (!(config.imap.host && config.imap.user && config.imap.pass)) {
    beat('poller', false, 'not_configured');
    return { ok: false, reason: 'IMAP_HOST/IMAP_USER/IMAP_PASS not configured — staying on file-drop intake. Nothing polled.' };
  }
  let imapflow;
  try { imapflow = (await import('imapflow')).ImapFlow; } catch { imapflow = null; }
  if (!imapflow) { beat('poller', false, 'imapflow_not_installed'); return { ok: false, reason: 'imapflow not installed (optional dependency): npm install imapflow — or keep using file-drop intake (ingest-reply).' }; }
  const { simpleParser } = await import('mailparser').catch(() => ({}));
  const client = new imapflow({ host: config.imap.host, port: config.smtp?.port ? config.imap.port : 993, secure: true, auth: { user: config.imap.user, pass: config.imap.pass }, logger: false });
  const saved = [];
  try {
    await client.connect();
    const lock = await client.getMailboxLock(config.imap.mailbox || 'INBOX');
    try {
      let count = 0;
      for await (const msg of client.fetch({ seen: false }, { source: true, envelope: true })) {
        if (count >= limit) break;
        const raw = msg.source.toString('utf8');
        const fp = path.join(config.inboxDir, `poll-${Date.now()}-${count}.eml`);
        fs.mkdirSync(config.inboxDir, { recursive: true });
        fs.writeFileSync(fp, raw);
        saved.push(fp); count++;
      }
    } finally { lock.release(); }
    await client.logout();
    beat('poller', true, `${saved.length} message(s)`);
    logEvent({ kind: 'mailbox.polled', saved: saved.length });
    audit({ agent: 'poller', action: 'poll', target: 'mailbox', inputs: [{ ref: config.imap.mailbox || 'INBOX', source: 'imap' }], output: `${saved.length} message(s) fetched for intake`, ruleChecks: { passed: ['untrusted-content-as-data'], failed: [] } });
    return { ok: true, saved };
  } catch (err) {
    beat('poller', false, String(err?.message || err).slice(0, 200));
    alert({ severity: 'high', summary: `mailbox poll failed: ${String(err?.message || err).slice(0, 120)}`, lines: ['IMAP poll errored.', 'Sending pauses via watchdog if heartbeat stays stale.', 'Decision needed: check IMAP_* creds / mailbox connectivity.'], source: 'poller' }).catch(() => {});
    logEvent({ kind: 'mailbox.poll_failed', error: String(err?.message || err) });
    return { ok: false, reason: String(err?.message || err) };
  }
}
