// Audit log — append-only JSONL, hash-chained, one line per decision.
// Enforces: Rules §Audit/logging ("If an action is not logged, it did not happen"),
// controls: JSONL append-only integrity, required fields (WAT time, agent, action,
// target, inputs w/ sources, output/decision, rule checks passed/failed, confidence,
// approval status + approver, autonomy level), decision trail, blocked-action counting.
// Format: agent-ops/data/audit.jsonl (gitignored). Agents may APPEND ONLY: this
// module exports no update/rewrite/delete for existing entries.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { config } from './config.mjs';

const AUDIT_FILE = () => path.join(config.dataDir, 'audit.jsonl');
export const REQUIRED_FIELDS = ['ts_utc', 'ts_wat', 'agent', 'action', 'target', 'rule_checks', 'approval', 'autonomy_level'];
const WAT_FMT = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const watString = (d) => WAT_FMT.format(d).replace(',', '').replace(/(\d+)\/(\d+)\/(\d+)/, '$3-$2-$1');
const hashOf = (obj) => crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex');

function readAll() {
  const fp = AUDIT_FILE();
  if (!fs.existsSync(fp)) return [];
  return fs.readFileSync(fp, 'utf8').split('\n').filter(Boolean).map((l, i) => { try { return JSON.parse(l); } catch (e) { return { ts_utc: 'PARSE_ERROR', seq: i, _unparsed: l.slice(0, 200) }; } });
}
// target = lead/client identifier ONLY (never free-text personal data)
export function audit({ agent, action, target = '', inputs = [], output = '', ruleChecks = { passed: [], failed: [] }, confidence = null, approval = { status: 'none', approver: null }, autonomyLevel = 0, note = '' } = {}) {
  if (!agent || !action) throw new Error('audit requires agent and action');
  if (/[\n\r]/.test(String(target))) throw new Error('target must be a single-line identifier, never free text');
  const fp = AUDIT_FILE(); fs.mkdirSync(path.dirname(fp), { recursive: true });
  const prev = readAll(); const prevHash = prev.length ? (prev[prev.length - 1].hash || '') : 'genesis';
  const now = new Date();
  const entry = { seq: prev.length + 1, ts_utc: now.toISOString(), ts_wat: watString(now), agent: String(agent), action: String(action), target: String(target), inputs: (inputs || []).map(i => ({ ref: String(i?.ref ?? i), source: i?.source ? String(i.source) : undefined })), output: String(output).slice(0, 1000), rule_checks: { passed: [...(ruleChecks.passed || [])], failed: [...(ruleChecks.failed || [])] }, confidence: confidence === null ? null : Number(confidence), approval: { status: String(approval?.status || 'none'), approver: approval?.approver ? String(approval.approver) : null }, autonomy_level: Number.isFinite(Number(autonomyLevel)) ? Number(autonomyLevel) : 0, note: String(note || '').slice(0, 300), prev_hash: prevHash };
  entry.hash = hashOf(entry);
  fs.appendFileSync(fp, JSON.stringify(entry) + '\n');
  return entry;
}
// Verify chain integrity + report blocked actions count (for the weekly scorecard).
export function verifyAuditChain() {
  const rows = readAll(); const problems = []; let prevHash = 'genesis';
  for (const r of rows) {
    if (r._unparsed) { problems.push(`line ${r.seq + 1}: unparsable JSON`); continue; }
    if (r.prev_hash !== prevHash) problems.push(`seq ${r.seq}: prev_hash mismatch (expected ${prevHash.slice(0, 12)}…, got ${String(r.prev_hash).slice(0, 12)}…)`);
    const { hash, ...rest } = r;
    if (hashOf(rest) !== hash) problems.push(`seq ${r.seq}: hash mismatch — entry altered after append`);
    prevHash = hash || prevHash;
  }
  const blocked = rows.filter(r => (r.rule_checks?.failed || []).length > 0).length;
  return { ok: problems.length === 0, entries: rows.length, blocked_actions: blocked, problems };
}
// Raw tail reader — used by the control room Safety screen (read-only; never writes).
export function readAuditTail(limit = 20, { failedOnly = false } = {}) {
  const rows = readAll().filter(r => !r._unparsed);
  const out = [];
  for (let i = rows.length - 1; i >= 0 && out.length < limit; i--) {
    const r = rows[i];
    const failed = (r.rule_checks?.failed || []).length;
    if (failedOnly && !failed) continue;
    out.push({ seq: r.seq, ts: r.ts_wat || r.ts_utc, agent: r.agent, action: r.action, target: r.target, output: r.output || '', failed: r.rule_checks?.failed || [], autonomy_level: r.autonomy_level });
  }
  return out;
}

export function auditSummary() {
  const rows = readAll(); const by = {}; for (const r of rows) by[r.action] = (by[r.action] || 0) + 1;
  return { entries: rows.length, by_action: by, verify: verifyAuditChain() };
}
