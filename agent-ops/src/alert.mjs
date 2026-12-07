// Escalation alerts — the founder hears about the things that need them NOW.
// Enforces: Rules §Escalation matrix (immediate/15-min/same-day tiers), univers.#12
// (failures raised, never silent), Playbook build-item 8; repeat at 2h & 4h until acked;
// alerts go to the founder's phone channel — here a generic HTTPS webhook
// (ALERT_WEBHOOK_URL: Slack/Make/Zapier/Twilio-compatible {text}) plus a durable
// local JSONL log. NO webhook configured → log_only, never faked as delivered.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { config } from './config.mjs';
const ALERTS_FILE = () => path.join(config.dataDir, 'alerts.jsonl');
const ACK_FILE = () => path.join(config.dataDir, 'alert_repeats.json');
export async function alert({ severity = 'medium', summary, lines = [], target = '', source = 'system' } = {}) {
  if (!summary) throw new Error('alert requires a summary');
  const threeLines = [lines[0] || summary, lines[1] || '', lines[2] || ''].slice(0, 3);
  const id = `alrt_${crypto.createHash('sha256').update(summary + Date.now() + Math.random()).digest('hex').slice(0, 10)}`;
  const entry = { id, ts: new Date().toISOString(), severity, summary: String(summary).slice(0, 300), lines: threeLines, target: String(target), source, acked: false };
  const fp = ALERTS_FILE(); fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.appendFileSync(fp, JSON.stringify(entry) + '\n');
  return deliver(entry);
}
async function deliver(entry) {
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return { ...entry, delivered: 'log_only', note: 'ALERT_WEBHOOK_URL not set — alert recorded locally; founder must review agent-ops/data/alerts.jsonl or the ops console' };
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: `[${entry.severity.toUpperCase()}] TaxOps AgentOps: ${entry.summary}${entry.lines[2] ? '\n→ decision needed: ' + entry.lines[2] : ''}` }), signal: AbortSignal.timeout(10000) });
    return { ...entry, delivered: res.ok ? 'webhook' : `webhook_http_${res.status}` };
  } catch (e) {
    return { ...entry, delivered: 'webhook_failed', error: String(e?.message || e).slice(0, 200) };
  }
}
export function listAlerts({ unackedOnly = false, limit = 50 } = {}) {
  const fp = ALERTS_FILE(); if (!fs.existsSync(fp)) return [];
  const rows = fs.readFileSync(fp, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
  return rows.filter(r => !unackedOnly || !r.acked).slice(-limit);
}
export function ackAlert(id) {
  // Append-only log: ack is a marker file, not a rewrite of the alert.
  const fp = ACK_FILE(); let m = {}; try { m = JSON.parse(fs.readFileSync(fp, 'utf8')); } catch {}
  m[String(id)] = { acked_at: new Date().toISOString() };
  const tmp = fp + '.tmp'; fs.mkdirSync(path.dirname(fp), { recursive: true }); fs.writeFileSync(tmp, JSON.stringify(m, null, 2)); fs.renameSync(tmp, fp);
  return { acked: true, id };
}
// Rules: no response within target → repeat at 2h and 4h, keep lead paused, never decide alone.
export function repeatUnacked(now = new Date()) {
  const fp = ACK_FILE(); let marks = {}; try { marks = JSON.parse(fs.readFileSync(fp, 'utf8')); } catch {}
  const repeated = [];
  for (const a of listAlerts({ unackedOnly: false })) {
    const ageH = (now - new Date(a.ts)) / 3600000;
    if (marks[a.id]?.acked_at || !Number.isFinite(ageH)) continue;
    const rep = marks[a.id] || {};
    if (ageH >= 4 && !rep.r4) { rep.r4 = true; repeated.push({ ...a, repeat: '4h' }); }
    else if (ageH >= 2 && !rep.r2) { rep.r2 = true; repeated.push({ ...a, repeat: '2h' }); }
    if (rep.r2 || rep.r4) marks[a.id] = rep;
  }
  const tmp = fp + '.tmp'; fs.mkdirSync(path.dirname(fp), { recursive: true }); fs.writeFileSync(tmp, JSON.stringify(marks, null, 2)); fs.renameSync(tmp, fp);
  return repeated;
}
