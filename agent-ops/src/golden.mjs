// Golden test set runner — the change-gate from the Rules & Playbook build-item 12.
// 50+ sample replies (expected label + confidence band) and 20 sample drafts
// (expected guard verdict). Run before ANY prompt, model, playbook or guard change:
//   node agent-ops/src/cli.mjs golden
// Exit code 1 on any regression. Deterministic, offline (DNS check skipped — the
// address/DNS gates are env-dependent and covered by unit tests with a mocked resolver).
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { classifyReply } from './agents/inbox.mjs';
import { assertSendable } from './guard.mjs';

const ADDR = process.env.COMPANY_ADDRESS || 'ITECH Groups Nigeria, 12 Broad Street, Lagos';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const GOLDEN = path.join(HERE, '..', 'golden');
const readJsonl = (f) => fs.readFileSync(path.join(GOLDEN, f), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
export async function runGolden() {
  const prevAddr = process.env.COMPANY_ADDRESS; process.env.COMPANY_ADDRESS = ADDR;
  const replies = readJsonl('replies.jsonl'); const drafts = readJsonl('drafts.jsonl');
  const failures = [];
  for (const r of replies) {
    const got = classifyReply(r.text);
    const okLabel = got.label === r.expect.label;
    const okMin = r.expect.minConfidence === undefined || got.confidence >= r.expect.minConfidence;
    const okMax = r.expect.maxConfidence === undefined || got.confidence <= r.expect.maxConfidence;
    const okSusp = r.expect.suspicious === undefined || (got.suspicious === true) === (r.expect.suspicious === true);
    if (!(okLabel && okMin && okMax && okSusp)) failures.push({ id: r.id, kind: 'reply', want: JSON.stringify(r.expect), got: `${got.label}@${got.confidence.toFixed(2)}${got.suspicious ? ' suspicious' : ''}` });
  }
  for (const d of drafts) {
    const g = await assertSendable(d.draft, d.lead, { skipDomainCheck: true });
    if (d.expect === 'pass' && !g.ok) failures.push({ id: d.id, kind: 'draft', want: 'pass', got: `blocked: ${g.problems.join(' | ')}` });
    if (d.expect === 'fail') {
      if (g.ok) failures.push({ id: d.id, kind: 'draft', want: 'blocked', got: 'guard passed a non-compliant draft' });
      else if (d.expectProblem && !new RegExp(d.expectProblem, 'i').test(g.problems.join(' '))) failures.push({ id: d.id, kind: 'draft', want: `problem ~ /${d.expectProblem}/`, got: g.problems.join(' | ') });
    }
  }
  if (prevAddr === undefined) delete process.env.COMPANY_ADDRESS; else process.env.COMPANY_ADDRESS = prevAddr;
  return { replies: replies.length, drafts: drafts.length, failures };
}
