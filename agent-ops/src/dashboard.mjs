// ITECH TaxOps — local operations dashboard.
//   node agent-ops/src/dashboard.mjs            (127.0.0.1:8787)
//   DASHBOARD_PORT=9000 node agent-ops/src/dashboard.mjs
//   DASHBOARD_HOST=0.0.0.0 DASHBOARD_USER=ops DASHBOARD_PASS=s3cret node agent-ops/src/dashboard.mjs
// Security model: loopback by default and no auth — only you, on this machine.
// If you bind to a non-loopback interface you MUST set DASHBOARD_USER/PASS
// (the process refuses to start otherwise) because this serves lead PII.
// Deliberately NOT deployed to Vercel; lead data stays on your machine.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { config } from './config.mjs';
import { loadLeads, loadEvents, logEvent } from './store.mjs';
import { listPending, approveDraft, rejectDraft } from './agents/outbox.mjs';
import { buildReport } from './agents/report.mjs';
import { draftAnswers } from './agents/responder.mjs';
import { bumps } from './agents/nurture.mjs';
import { scoreLeads } from './agents/scoring.mjs';
import { autopilot } from './agents/autopilot.mjs';
import { autopilotKilled } from './kill.mjs';
import { sendsToday, dailyAllowance } from './governor.mjs';
import { onboard } from './agents/onboard.mjs';
import { learn } from './agents/learn.mjs';

const HOST = process.env.DASHBOARD_HOST || '127.0.0.1';
const PORT = Number(process.env.DASHBOARD_PORT || 8787);
const USER = process.env.DASHBOARD_USER || '';
const PASS = process.env.DASHBOARD_PASS || '';
if (!/^(127\.|localhost$|::1$)/.test(HOST) && (!USER || !PASS)) {
  console.error('Refusing to bind', HOST, 'without DASHBOARD_USER and DASHBOARD_PASS — this dashboard serves lead PII.'); process.exit(1);
}
const KILL_FILE = path.join(config.root, 'agent-ops', '.autopilot-kill');
const logsDir = path.join(config.root, 'agent-ops', 'logs');

function state() {
  const leads = loadLeads(); const events = loadEvents(); const localDay = new Date(); localDay.setHours(0, 0, 0, 0);
  const stage = leads.reduce((m, l) => ((m[l.stage || 'unknown'] = (m[l.stage || 'unknown'] || 0) + 1), m), {});
  const pending = listPending();
  const replied = leads.filter(l => (l.thread || []).some(m => m.direction === 'in') || l.stage === 'replied');
  const esc = leads.filter(l => l.last_reply_class === 'escalate_human').length;
  const recent = events.slice(-25).reverse();
  const reportFile = fs.existsSync(logsDir) ? fs.readdirSync(logsDir).filter(f => f.startsWith('report-')).sort().pop() : null;
  const learningFile = fs.existsSync(logsDir) ? fs.readdirSync(logsDir).filter(f => f.startsWith('learning-')).sort().pop() : null;
  return {
    now: new Date().toISOString(),
    config: { dryRun: config.dryRun, autopilotSend: config.autopilotSend, cap: dailyAllowance().allowance, capRamp: dailyAllowance().ramp, approvalRequired: config.approvalRequired, llm: config.llmProvider !== 'none', smtpConfigured: !!(config.smtp.host && config.smtp.user && config.smtp.pass), senderEmail: config.senderEmail },
    killSwitch: { on: autopilotKilled(), file: fs.existsSync(KILL_FILE), env: /^(1|true|yes)$/i.test(String(process.env.AUTOPILOT_KILL || '')) },
    sentToday: sendsToday(events),
    counts: { leads: leads.length, by_stage: stage, pending_approvals: pending.length, replied_total: replied.length, escalations: esc },
    pending, recent, reportFile, learningFile
  };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
const latestReport = () => { if (!fs.existsSync(logsDir)) return null; const f = fs.readdirSync(logsDir).filter(f => f.startsWith('report-')).sort().pop(); return f ? { file: f, markdown: fs.readFileSync(path.join(logsDir, f), 'utf8') } : null; };
const page = (s) => `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>ITECH TaxOps — Ops Console</title><meta name="robots" content="noindex,nofollow">
<style>
:root{--green:#14532d;--gold:#d4a017;--paper:#fbfaf6;--card:#fff;--line:#e7e4da;--ink:#111827;--muted:#4b5563;--red:#b91c1c;--amber:#92400e}
*{box-sizing:border-box;margin:0;padding:0}body{font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;background:var(--paper);color:var(--ink);line-height:1.5}
.wrap{max-width:1180px;margin:0 auto;padding:0 16px 3rem}header{background:var(--green);color:#fff;padding:.8rem 0;position:sticky;top:0;z-index:5}
header .wrap{display:flex;justify-content:space-between;align-items:center}h1{font-size:1.05rem;letter-spacing:.05em}h1 small{color:var(--gold);letter-spacing:.18em;font-size:.65rem;display:block}
.pill{display:inline-block;border-radius:999px;padding:.15rem .65rem;font-size:.72rem;font-weight:800;margin-left:.4rem;vertical-align:middle}
.ok{background:#dcfce7;color:#166534}.warn{background:#fef3c7;color:var(--amber)}.bad{background:#fee2e2;color:var(--red)}.info{background:#eef2ff;color:#3730a3}
h2{font-size:.95rem;color:var(--green);margin:1.3rem 0 .45rem;letter-spacing:.02em}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.6rem;margin-top:.6rem}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:.6rem .7rem}.kpi b{font-size:1.35rem;color:var(--green)}.kpi span{display:block;font-size:.7rem;color:var(--muted);text-transform:uppercase;letter-spacing:.05em}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:.8rem .9rem;margin:.6rem 0}
table{width:100%;border-collapse:collapse;font-size:.8rem}th,td{text-align:left;padding:.35rem .4rem;border-bottom:1px solid var(--line)}th{color:var(--green);font-size:.68rem;text-transform:uppercase;letter-spacing:.05em}
button{cursor:pointer;border:0;border-radius:8px;padding:.35rem .7rem;font-weight:700;font-size:.78rem}.b-approve{background:var(--green);color:#fff}.b-exec{background:var(--gold);color:#241a02}.b-reject{background:#fee2e2;color:var(--red)}.b-run{background:var(--card);color:var(--green);border:1px solid var(--green)}
button:disabled{opacity:.45;cursor:not-allowed}details{margin:.3rem 0}summary{cursor:pointer;font-weight:600;color:var(--green);font-size:.82rem}
pre{background:#0f172a;color:#e2e8f0;border-radius:10px;padding:.7rem;overflow:auto;font-size:.72rem;max-height:420px}
.banner{border-radius:10px;padding:.5rem .8rem;font-size:.82rem;margin-top:.6rem}.banner.red{background:#fee2e2;color:var(--red);border:1px solid #fca5a5;font-weight:700}.banner.gray{background:#f3f4f6;color:#374151}
.mono{font-family:ui-monospace,Menlo,monospace;font-size:.72rem}
</style></head><body>
<header><div class="wrap"><h1>ITECH TAX OPS RECOVERY<small>OPS CONSOLE · LOCAL ONLY</small></h1><div class="mono" id="clock"></div></div></header>
<main class="wrap">
${s.killSwitch.on ? `<div class="banner red">KILL SWITCH IS ON — autopilot will NOT send. ${s.killSwitch.file ? '(agent-ops/.autopilot-kill exists — delete it to re-enable)' : '(AUTOPILOT_KILL env is set)'}</div>` : `<div class="banner gray">Kill switch off.</div>`}
<div class="grid">
  <div class="kpi"><b>${s.counts.leads}</b><span>Leads</span></div>
  <div class="kpi"><b>${s.counts.pending_approvals}</b><span>Pending approvals</span></div>
  <div class="kpi"><b>${s.counts.replied_total}</b><span>Replied</span></div>
  <div class="kpi"><b>${s.counts.escalations}</b><span>Escalations (human)</span></div>
  <div class="kpi"><b>${esc(s.sentToday)}/${esc(s.config.cap)}</b><span>Sends today / cap</span></div>
  <div class="kpi"><b>${s.config.smtpConfigured ? '✓' : '✗'}</b><span>SMTP credentials</span></div>
</div>
<h2>Send mode <span class="pill ${s.config.dryRun ? 'warn' : 'bad'}">${s.config.dryRun ? 'DRY_RUN — nothing sends' : 'LIVE (DRY_RUN=false)'}</span><span class="pill ${s.config.autopilotSend ? 'bad' : 'info'}">${s.config.autopilotSend ? 'AUTOPILOT SEND ENABLED' : 'autopilot send disabled'}</span><span class="pill info">approval ${s.config.approvalRequired ? 'required' : 'NOT required'}</span><span class="pill info">cap ${s.config.cap}/day (ramp ${s.config.capRamp})</span></h2>

<h2>Pending approvals (${s.pending.length})</h2><div class="card" id="outbox"><table><thead><tr><th>Lead</th><th>To</th><th>ICP</th><th>Subject</th><th>Action</th></tr></thead><tbody id="outboxRows">${s.pending.map(d => `<tr><td>${esc(d.lead)}</td><td class="mono">${esc(d.to)}</td><td>${esc(d.icp ?? '')}</td><td>${esc(d.subject)}<br><details><summary>body</summary><pre>${esc(d.body || '')}</pre></details></td><td><button class="b-approve" onclick="act('approve','${esc(d.id)}')">Approve</button> <button class="b-exec" onclick="if(confirm('Send NOW if the safety gate allows?'))act('approveExecute','${esc(d.id)}')">Approve &amp; send</button><br><button class="b-reject" onclick="const r=prompt('Reject reason','not suitable'); if(r!==null) act('reject','${esc(d.id)}',r)">Reject</button></td></tr>`).join('') || '<tr><td colspan="5">Nothing pending. Run “Autopilot pass” or “Draft” below.</td></tr>'}</tbody></table></div>

<h2>Actions</h2><div class="card">
  <button class="b-run" onclick="run('report')">Rebuild report</button>
  <button class="b-run" onclick="run('answer')">Draft answers to replies</button>
  <button class="b-run" onclick="run('bumps')">Draft day-3/day-8 follow-ups</button>
  <button class="b-run" onclick="run('score')">Re-score ICP</button>
  <button class="b-run" onclick="run('learn')">Learning report (no apply)</button>
  <button class="b-run" onclick="if(confirm('Run the unattended pass? It respects DRY_RUN, cap, kill switch and SMTP gates.'))run('autopilot')">Autopilot pass</button>
</div>
<h2>Pipeline by stage</h2><div class="card mono">${esc(JSON.stringify(s.counts.by_stage, null, 1))}</div>
<h2>Recent events</h2><div class="card"><table><thead><tr><th>When</th><th>Kind</th><th>Detail</th></tr></thead><tbody>${s.recent.map(e => `<tr><td class="mono">${esc((e.at || '').slice(5, 19).replace('T', ' '))}</td><td>${esc(e.kind)}</td><td class="mono">${esc(Object.entries(e).filter(([k]) => !['at', 'kind'].includes(k)).map(([k, v]) => k + '=' + (typeof v === 'object' ? JSON.stringify(v) : v)).join(' · ')).slice(0, 180)}</td></tr>`).join('')}</tbody></table></div>
<h2>Pipeline report</h2><div class="card" id="report"><button class="b-run" onclick="loadReport()">Load latest report</button><pre id="reportBody" style="margin-top:.5rem">(not loaded — reports are generated on demand; click “Rebuild report”)</pre></div>
<p class="mono" style="color:var(--muted);margin-top:1rem">Local console — data never leaves this machine. Not for deployment. Kill switch: touch agent-ops/.autopilot-kill · Logs: agent-ops/logs/ · Learning hints: node agent-ops/src/cli.mjs learn [--apply|--revert]</p>
</main>
<script>
const clock=document.getElementById('clock');setInterval(()=>{clock.textContent=new Date().toISOString().slice(0,19).replace('T',' ')+' UTC'},1000);clock.textContent=new Date().toISOString().slice(0,19).replace('T',' ')+' UTC';
async function act(kind,id,extra){const map={approve:['/api/approve',{id}],approveExecute:['/api/approve',{id,execute:true}],reject:['/api/reject',{id,reason:extra}]};const [url,body]=map[kind];const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});const j=await r.json();alert(JSON.stringify(j,null,1).slice(0,800));location.reload()}
async function run(job){const r=await fetch('/api/run',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({job})});const j=await r.json();alert(JSON.stringify(j,null,1).slice(0,900));location.reload()}
async function loadReport(){const r=await fetch('/api/report');const j=await r.json();document.getElementById('reportBody').textContent=j.markdown||JSON.stringify(j)}
setInterval(()=>{if(!document.querySelector('pre:focus'))location.reload()},15000)
</script>
</body></html>`;

function authOk(req) {
  if (!USER) return true; // loopback-only mode
  const h = req.headers.authorization || '';
  const m = /^Basic (.+)$/.exec(h); if (!m) return false;
  const [u, p] = Buffer.from(m[1], 'base64').toString('utf8').split(':');
  const a = Buffer.from(String(u || '')); const b = Buffer.from(String(USER));
  const c = Buffer.from(String(p || '')); const d = Buffer.from(String(PASS));
  return a.length === b.length && c.length === d.length && crypto.timingSafeEqual(a, b) && crypto.timingSafeEqual(c, d);
}
async function readBody(req) { return new Promise((resolve, reject) => { let n = 0; const chunks = []; req.on('data', c => { n += c.length; if (n > 65536) { reject(new Error('body too large')); req.destroy(); return; } chunks.push(c); }); req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8'))); req.on('error', reject); }); }

const server = http.createServer(async (req, res) => {
  try {
    if (!authOk(req)) { res.writeHead(401, { 'www-authenticate': 'Basic realm="itech-taxops"' }); return res.end('auth required'); }
    const url = new URL(req.url, `http://${HOST}:${PORT}`);
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return res.end(page(state())); }
    if (req.method === 'GET' && url.pathname === '/api/state') return json(res, 200, state());
    if (req.method === 'GET' && url.pathname === '/api/report') return json(res, 200, latestReport() || { markdown: '' });
    if (req.method === 'GET' && url.pathname === '/api/leads') { const leads = loadLeads(); return json(res, 200, leads.map(l => ({ id: l.id, company: l.company, sector: l.sector, icp: l.icp_score, verdict: l.icp_verdict, stage: l.stage, email: l.contact_email, reply: l.last_reply_class || null }))); }
    if (req.method === 'POST' && url.pathname === '/api/approve') { const b = JSON.parse(await readBody(req) || '{}'); const r = await approveDraft(b.id, { execute: !!b.execute }); logEvent({ kind: 'dashboard.approve', draft: b.id, execute: !!b.execute, ok: r.ok }); return json(res, 200, r); }
    if (req.method === 'POST' && url.pathname === '/api/reject') { const b = JSON.parse(await readBody(req) || '{}'); const r = rejectDraft(b.id, b.reason || 'not suitable'); logEvent({ kind: 'dashboard.reject', draft: b.id, ok: r.ok }); return json(res, 200, r); }
    if (req.method === 'POST' && url.pathname === '/api/onboard') { const b = JSON.parse(await readBody(req) || '{}'); const r = onboard(b.leadId); return json(res, 200, r); }
    if (req.method === 'POST' && url.pathname === '/api/run') {
      const b = JSON.parse(await readBody(req) || '{}'); let out;
      if (b.job === 'report') out = buildReport();
      else if (b.job === 'answer') out = await draftAnswers({ limit: 20 });
      else if (b.job === 'bumps') out = bumps();
      else if (b.job === 'score') out = { scored: scoreLeads().leads.length };
      else if (b.job === 'learn') out = learn({});
      else if (b.job === 'autopilot') out = await autopilot({ draftLimit: 10 });
      else return json(res, 400, { error: 'unknown job' });
      logEvent({ kind: 'dashboard.run', job: b.job });
      return json(res, 200, out);
    }
    res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found');
  } catch (e) {
    json(res, 500, { error: String(e && e.message || e) });
  }
});
server.listen(PORT, HOST, () => {
  console.log(`ITECH TaxOps ops console on http://${HOST}:${PORT}  (loopback: ${/^(127\.|localhost$|::1$)/.test(HOST)}${USER ? ', basic auth ON' : ''})`);
});
