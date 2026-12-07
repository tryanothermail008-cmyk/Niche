import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
const envFile = path.join(root, 'agent-ops', '.env');
if (fs.existsSync(envFile)) {
  for (const raw of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
    if (!(key in process.env)) process.env[key] = val;
  }
}
const bool = (v, dflt) => (v === undefined ? dflt : /^(1|true|yes|on)$/i.test(v));
const num = (v, dflt) => { const n = Number(v); return Number.isFinite(n) ? n : dflt; };
const env = process.env;
export const config = {
  root,
  dataDir: path.resolve(root, env.DATA_DIR || './agent-ops/data'),
  inboxDir: path.resolve(root, env.INBOX_DIR || './agent-ops/inbox'),
  outboxDir: path.resolve(root, env.OUTBOX_DIR || './agent-ops/outbox'),
  dryRun: bool(env.DRY_RUN, true),
  approvalRequired: bool(env.APPROVAL_REQUIRED, true),
  // Autopilot: unattended capped sending (opt-in). See src/agents/autopilot.mjs.
  autopilotSend: bool(env.AUTOPILOT_SEND, false),
  autopilotCapOverride: env.AUTOPILOT_DAILY_SEND_CAP === undefined ? null : Math.max(0, num(env.AUTOPILOT_DAILY_SEND_CAP, 0)), // optional hard ceiling on the 5/10/15 ramp (governor.mjs)
  companyAddress: env.COMPANY_ADDRESS || '',
  senderName: env.SENDER_NAME || 'Your Name',
  senderEmail: env.SENDER_EMAIL || 'founder@example.com',
  replyTo: env.REPLY_TO || env.SENDER_EMAIL || 'founder@example.com',
  companyName: env.COMPANY_NAME || 'Your Company',
  companyWebsite: env.COMPANY_WEBSITE || 'https://example.com',
  companyTagline: env.COMPANY_TAGLINE || 'We recover unclaimed VAT/WHT credits and fix the e-invoice failures draining Nigerian finance teams.',
  llmProvider: env.LLM_PROVIDER || 'none',
  llmBaseUrl: env.LLM_BASE_URL || 'https://api.openai.com/v1',
  llmApiKey: env.LLM_API_KEY || '',
  llmModel: env.LLM_MODEL || 'gpt-4o-mini',
  webFetchTimeoutMs: num(env.WEB_FETCH_TIMEOUT_MS, 8000),
  smtp: { host: env.SMTP_HOST || '', port: num(env.SMTP_PORT, 587), user: env.SMTP_USER || '', pass: env.SMTP_PASS || '', secure: bool(env.SMTP_SECURE, false) },
  imap: { host: env.IMAP_HOST || '', port: num(env.IMAP_PORT, 993), user: env.IMAP_USER || '', pass: env.IMAP_PASS || '', mailbox: env.IMAP_MAILBOX || 'INBOX' },
  braveKey: env.BRAVE_API_KEY || '',
  serpKey: env.SERPAPI_KEY || ''
};
export function assertSafeSend() {
  if (config.dryRun) return { ok: false, reason: 'DRY_RUN=true — drafts are written to outbox/, nothing is sent.' };
  if (config.approvalRequired) return { ok: false, reason: 'APPROVAL_REQUIRED=true — approve each draft with: node agent-ops/src/cli.mjs approve <id> --execute' };
  if (!config.smtp.host || !config.smtp.user || !config.smtp.pass) return { ok: false, reason: 'SMTP credentials missing.' };
  return { ok: true };
}
