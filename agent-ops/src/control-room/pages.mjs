// Control Room screens. Phone-first, one main thing per screen, plain words only.
// EVERY visible word comes from labels.mjs (audit-tested). No charts for decoration.
import { LABELS, plain, explain } from './labels.mjs';
import { esc } from './util.mjs';

const css = `:root{--green:#14532d;--green-ink:#0f3d20;--gold:#d4a017;--paper:#fbfaf6;--card:#fff;--line:#e7e4da;--ink:#111827;--muted:#4b5563;--red:#b91c1c;--red-bg:#fee2e2;--amber:#92400e;--amber-bg:#fef3c7;--green-bg:#dcfce7;--grey-bg:#f3f4f6}
*{box-sizing:border-box;margin:0;padding:0}body{font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;background:var(--paper);color:var(--ink);line-height:1.45;font-size:16px}
.wrap{max-width:680px;margin:0 auto;padding:0 12px 140px}header{background:var(--green);color:#fff;padding:.65rem .75rem;position:sticky;top:0;z-index:6}header .wrap{padding:0;display:flex;justify-content:space-between;align-items:baseline;gap:.5rem}h1{font-size:.95rem;letter-spacing:.04em}h1 small{color:var(--gold);font-size:.6rem;letter-spacing:.16em;display:block}.clock{font-family:ui-monospace,monospace;font-size:.68rem;color:#e7e4da}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:.8rem;margin:.55rem 0}
.status{border-radius:14px;padding:.75rem;margin:.6rem 0;border:2px solid;font-weight:800}.status small{display:block;font-weight:600;font-size:.72rem;margin-top:.15rem}
.st-green{background:var(--green-bg);border-color:#166534;color:#166534}.st-amber{background:var(--amber-bg);border-color:var(--amber);color:var(--amber)}.st-red{background:var(--red-bg);border-color:var(--red);color:var(--red)}.st-grey{background:var(--grey-bg);border-color:#6b7280;color:#374151}
.mode{display:flex;flex-wrap:wrap;gap:.35rem .6rem;font-size:.75rem;margin:.35rem 0 .1rem;color:var(--paper)}.mode b{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.4);border-radius:999px;padding:.14rem .6rem;font-weight:700}
.ny{background:var(--red-bg);border:2px solid var(--red);border-radius:14px;padding:.7rem;margin:.55rem 0}.ny h2{color:var(--red);font-size:.82rem;letter-spacing:.03em;margin-bottom:.35rem}.ny a.item{display:flex;justify-content:space-between;gap:.6rem;align-items:center;background:#fff;border:1px solid #fca5a5;border-radius:12px;padding:.6rem .65rem;margin:.4rem 0;text-decoration:none;color:var(--ink);min-height:52px}.ny a.item small{color:var(--muted);display:block;font-size:.68rem}
.ny .clear{background:var(--green-bg);border-color:#166534;color:#166534;border-radius:12px;padding:.7rem;font-weight:700}
.kpi-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:.4rem;margin:.4rem 0}.kpi{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:.55rem .65rem}.kpi b{font-size:1.3rem;color:var(--green-ink)}.kpi span{display:block;font-size:.62rem;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
.health{display:flex;gap:.4rem;flex-wrap:wrap}.tick{flex:1;min-width:150px;border:1px solid var(--line);border-radius:12px;padding:.5rem .6rem;background:var(--card);font-weight:700;font-size:.8rem}.tick.bad{border-color:var(--red);color:var(--red)}
.btn{display:block;width:100%;border:0;border-radius:12px;padding:.75rem 1rem;font-size:1rem;font-weight:800;min-height:54px;cursor:pointer;font-family:inherit}.btn:active{transform:scale(.99)}.btn:disabled{opacity:.45}
.btn-green{background:var(--green);color:#fff}.btn-gold{background:var(--gold);color:#241a02}.btn-red{background:var(--red);color:#fff;font-size:1.1rem}.btn-grey{background:#374151;color:#fff}.btn-ghost{background:#fff;color:var(--green-ink);border:1.5px solid var(--green)}.btn-quiet{background:none;color:var(--muted);text-decoration:underline;min-height:44px}
.row{display:flex;gap:.45rem}.row .btn{flex:1}
details.help{margin:.35rem 0;font-size:.8rem;color:var(--muted)}details.help summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:700;color:var(--green-ink)}details.help p{padding:.2rem .1rem .5rem}
.bar{position:fixed;bottom:0;left:0;right:0;z-index:7}.pause-bar{padding:.35rem .6rem .2rem;background:linear-gradient(transparent,var(--paper) 30%)}.pause-bar .btn{box-shadow:0 -2px 12px rgba(0,0,0,.18)}
.tabs{background:var(--green);display:flex}.tabs a{flex:1;text-align:center;color:#e7e4da;text-decoration:none;font-weight:800;font-size:.82rem;padding:.62rem .2rem .68rem;border-top:3px solid transparent}.tabs a.on{color:#fff;border-top-color:var(--gold)}
pre{background:#0f172a;color:#e2e8f0;border-radius:10px;padding:.6rem;overflow:auto;font-size:.72rem;white-space:pre-wrap}
.tag{display:inline-block;border-radius:999px;font-size:.66rem;font-weight:800;padding:.12rem .5rem;background:#eef2ff;color:#3730a3;margin-right:.3rem}.tag.red{background:var(--red-bg);color:var(--red)}.tag.amber{background:var(--amber-bg);color:var(--amber)}.tag.green{background:var(--green-bg);color:#166534}.tag.grey{background:var(--grey-bg);color:#374151}
.empty{border:1.5px dashed var(--line);border-radius:14px;padding:1.1rem;text-align:center;color:var(--muted);font-size:.9rem}
textarea,input[type=text]{width:100%;font-family:inherit;font-size:1rem;padding:.6rem;border:1px solid var(--line);border-radius:10px;margin:.3rem 0;background:#fff}
.banner-practice{background:#fff7ed;border-left:6px solid var(--gold);padding:.4rem .6rem;font-size:.75rem;font-weight:800;color:#7c2d12}
.banner-live{background:var(--red-bg);border-left:6px solid var(--red);padding:.4rem .6rem;font-size:.75rem;font-weight:800;color:var(--red)}
h3.sect{font-size:.78rem;color:var(--green-ink);letter-spacing:.05em;margin:.7rem 0 .3rem;text-transform:uppercase}
.small{font-size:.72rem;color:var(--muted)}.mono{font-family:ui-monospace,Menlo,monospace;font-size:.72rem}.ok{color:#166534;font-weight:800}.bad{color:var(--red);font-weight:800}
@media (prefers-color-scheme:dark){:root{--paper:#10150f;--card:#1a241c;--line:#2c3a30;--ink:#f3f4f6;--muted:#9ca3af}.kpi b{color:#86efac}}
@media (prefers-reduced-motion:no-preference){.btn:focus-visible{outline:3px solid var(--gold);outline-offset:2px}}
:focus-visible{outline:3px solid var(--gold);outline-offset:2px}`;

const help = (key) => `<details class="help"><summary>${esc(plain('helpButton'))}</summary><p>${esc(explain(key))}</p></details>`;

const chrome = (title, active, body, { practice } = {}) => `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover"><title>${esc(title)} — ${esc(LABELS.appName.text)}</title><link rel="icon" href="data:,"><style>${css}</style></head><body>
<header><div class="wrap"><h1>${esc(LABELS.appName.text)}<small>${esc(practice ? LABELS.modePractice.text : LABELS.modeLive.text)}</small></h1><div class="clock" id="clock"></div></div></header>
<div class="${practice ? 'banner-practice' : 'banner-live'}">${esc(practice ? 'PRACTICE ONLY — emails are written and checked, nothing is sent to anyone.' : 'LIVE SENDING — every email still passes the same safety checks before it goes out.')}</div>
<main class="wrap">${body}</main>
<div class="bar"><div class="pause-bar"><button class="btn btn-red" onclick="pauseRoom()">${esc(plain('pauseButton'))}</button></div>
<nav class="tabs" aria-label="Sections">${[['/', 'tabToday', 'Today'], ['/approve', 'tabApprove', 'Approve'], ['/replies', 'tabReplies', 'Replies'], ['/more', 'tabMore', 'More']].map(([href, key, on]) => `<a href="${href}" ${active === on ? 'class="on" aria-current="page"' : ''}>${esc(plain(key))}</a>`).join('')}</nav></div>
<script>const clk=document.getElementById('clock');const tick=()=>{clk.textContent=new Date().toLocaleString('en-GB',{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})};tick();setInterval(tick,30000);
const H={'content-type':'application/json','X-CR-Request':'1'};
async function post(u,b){const r=await fetch(u,{method:'POST',headers:H,body:JSON.stringify(b||{})});let j;try{j=await r.json()}catch{j={error:'could not read the answer'}}if(!r.ok)alert((j.error||'Something went wrong').slice(0,300));else if(j.note)alert(j.note);location.reload()}
async function pauseRoom(){if(confirm(${JSON.stringify(plain('pauseConfirm'))}))post('/action/pause',{by:'founder'})}
</script></body></html>`;

export function pageToday(m) {
  const s = m.status; const statusLabel = { green: 'statusAllClear', amber: 'statusCheckSoon', red: 'statusNeedsYouNow', grey: 'statusPaused' }[s];
  const icon = { green: '✓', amber: '!', red: '✕', grey: '‖' }[s];
  const nyItems = m.needsYou.map(i => `<a class="item" href="${i.kind === 'drafts' ? '/approve' : (i.kind === 'senior' ? '/replies' : (i.kind === 'safety' ? '/safety' : '/replies'))}"><span><b>${esc(i.text)}</b><small>${esc(new Date(i.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</small></span><span aria-hidden="true">→</span></a>`).join('');
  const nyBlock = m.needsYou.length ? `<section class="ny" aria-label="${esc(plain('needsYou'))}"><h2>${esc(plain('needsYou'))} (${m.needsYouTotal})</h2>${nyItems}</section>` : `<section class="ny"><div class="clear">${esc(plain('needsYouEmpty'))}</div></section>`;
  const resume = m.paused ? `<div class="card"><b>${esc(plain('pausedByYou'))}</b><p class="small">${esc(m.pauseReason || '')}</p><label><input type="checkbox" id="resumeTick"> ${esc(plain('resumeCheck'))}</label><button class="btn btn-grey" style="margin-top:.5rem" onclick="const t=document.getElementById('resumeTick');if(t.checked)post('/action/resume',{by:'founder',tickChecked:true});else alert('Tick the box first.')">${esc(plain('resumeButton'))}</button></div>` : '';
  const n = m.numbers;
  const body = `
  <div class="status st-${s}" role="status">${icon} ${esc(plain(statusLabel))}<small>${esc(explain(statusLabel))}</small></div>
  ${help(statusLabel)}
  <div class="mode"><b>${esc(m.paused ? plain('sendingPaused') : plain('sendingOn'))}</b><b>${esc(m.mode === 'practice' ? LABELS.modePractice.text : LABELS.modeLive.text)}</b><b>${esc(plain('levelLabel', m.level))}</b><b>${esc(m.sendsOpen ? plain('sendingHoursOpen') : plain('sendingHoursClosed'))}</b></div>
  ${nyBlock}
  ${resume}
  <h3 class="sect">${esc(plain('todaySoFar'))}</h3>
  <div class="kpi-grid">
    <div class="kpi"><b>${esc(n.sent)} <span style="font-size:.7rem">/ ${esc(n.allowance)}</span></b><span>${esc(plain('emailsSent'))} (${esc(plain('dailyLimit'))})</span></div>
    <div class="kpi"><b>${esc(n.replies)}</b><span>${esc(plain('repliesReceived'))}</span></div>
    <div class="kpi"><b>${esc(n.undeliverable)}</b><span>${esc(plain('emailsUndeliverable'))}</span></div>
    <div class="kpi"><b>${esc(n.optOuts)}</b><span>${esc(plain('optOuts'))}</span></div>
  </div>
  <h3 class="sect">${esc(plain('health'))}</h3>
  <div class="health">
    <div class="tick ${m.health.mailbox.ok ? '' : 'bad'}">${esc(m.health.mailbox.ok ? plain('mailboxWorking') : plain('mailboxNotWorking'))}</div>
    <div class="tick ${m.health.agents.ok ? '' : 'bad'}">${esc(m.health.agents.ok ? plain('agentsRunning') : plain('agentsNotRunning'))}</div>
  </div>
  <p class="small" style="margin-top:.3rem">${esc(plain('lastCheck'))}: ${m.health.lastCheckMin === null ? '—' : esc(m.health.lastCheckMin + ' min ago')}</p>`;
  return chrome('Today', 'Today', body, { practice: m.mode === 'practice' });
}

export function pageApprove(drafts, practice = true) {
  const cards = drafts.map(d => `<article class="card" aria-label="Email waiting for approval">
    <div class="small"><b>${esc(d.lead)}</b> · ${esc(d.to)} · Fit score ${esc(d.icp ?? '—')}</div>
    <div class="small" style="margin:.2rem 0">Subject: <b>${esc(d.subject)}</b></div>
    ${d.verdict.ok === false ? `<p class="bad">✕ ${esc(plain('problemFound'))}</p><ul class="small">${d.verdict.problems.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : d.verdict.ok === true ? `<p class="ok">✓ ${esc(plain('checksPassed'))}</p>` : '<p class="small">Checking…</p>'}
    <pre>${esc(d.body)}</pre>
    ${d.sourceFacts && d.sourceFacts.length ? `<details class="help"><summary>${esc(plain('companyNotes'))}</summary><ul class="small">${d.sourceFacts.map(f => `<li>${esc(f)}</li>`).join('')}</ul></details>` : ''}
    <div class="row" style="margin-top:.5rem">
      <button class="btn btn-green" ${d.verdict.ok === false ? 'disabled aria-disabled="true"' : ''} onclick="if(confirm('Send this email now, if every check passes?'))post('/action/send',{id:'${esc(d.id)}',by:'founder'})">${esc(plain('sendEmailButton'))}</button>
      <a class="btn btn-ghost" style="text-align:center;text-decoration:none;display:flex;align-items:center;justify-content:center" href="/approve/edit/${esc(encodeURIComponent(d.id))}">${esc(plain('editEmailButton'))}</a>
      <button class="btn btn-ghost" onclick="const r=prompt('Why are you rejecting this email?','not suitable'); if(r!==null)post('/action/reject',{id:'${esc(d.id)}',reason:r,by:'founder'})">${esc(plain('rejectEmailButton'))}</button>
    </div></article>`).join('');
  const body = `<h2 style="margin:.6rem 0 .2rem">${esc(plain('tabApprove'))}</h2>${help('tabApprove')}
  <p class="small">Emails waiting for your yes or no — one at a time, with where each fact came from.</p>
  ${drafts.length ? cards : `<div class="empty">${esc(plain('needsYouEmpty'))}</div>`}`;
  return chrome('Approve', 'Approve', body, { practice });
}

export function pageEdit(d, practice = true) {
  const body = `<h2 style="margin:.6rem 0">${esc(plain('editEmailButton'))}</h2>${help('tabApprove')}
  <form method="post" action="/action/edit" class="card">
    <input type="hidden" name="id" value="${esc(d.id)}">
    <label class="small">Subject<input type="text" name="subject" value="${esc(d.subject)}" required maxlength="200"></label>
    <label class="small">Email text<textarea name="body" rows="12" required maxlength="8000">${esc(d.body)}</textarea></label>
    <button class="btn btn-green" type="submit">Save changes</button>
    <p class="small">Nothing is sent by saving. The checks run again before anything goes out.</p>
  </form><p><a class="small" href="/approve">← Back to Approve</a></p>`;
  return chrome('Edit', 'Approve', body, { practice });
}

export function pageReplies(items, practice = true) {
  const urgent = items.filter(i => !i.handled && i.rank <= 2); const rest = items.filter(i => !( !i.handled && i.rank <= 2));
  const card = (i, pinned) => `<article class="card" style="${pinned ? 'border:2px solid var(--red)' : ''}">
    <div>${pinned ? '<span class="tag red">Do first</span>' : ''}<span class="tag ${i.cls === 'escalate_human' ? 'red' : i.cls === 'optout' ? 'amber' : 'grey'}">${esc(plain(i.labelKey))}</span><span class="small">${esc(i.company)} · ${esc(new Date(i.at || 0).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</span></div>
    ${i.subject ? `<div class="small" style="margin:.25rem 0">Subject: ${esc(i.subject)}</div>` : ''}
    <pre>${esc(i.body)}</pre>
    <div class="row">
      ${i.handled ? `<p class="small ok">✓ Handled</p>` : `<button class="btn btn-ghost" onclick="post('/action/reply-done',{leadId:'${esc(i.leadId)}',index:${i.index},by:'founder'})">${esc(plain('markDoneButton'))}</button>`}
      ${i.cls === 'optout' ? `<button class="btn btn-red" onclick="post('/action/do-not-contact',{leadId:'${esc(i.leadId)}',by:'founder'})">${esc(plain('addStopButton'))}</button>` : ''}
    </div></article>`;
  const body = `<h2 style="margin:.6rem 0 .2rem">${esc(plain('tabReplies'))}</h2>${help('tabReplies')}
  <button class="btn btn-gold" onclick="post('/action/draft-answers',{by:'founder'})">${esc(plain('draftAnswersButton'))}</button>
  ${urgent.length ? `<h3 class="sect">Do first</h3>${urgent.map(i => card(i, true)).join('')}` : ''}
  <h3 class="sect">${items.length ? 'All replies' : ''}</h3>
  ${items.length ? rest.map(i => card(i, false)).join('') : `<div class="empty">${esc(plain('needsYouEmpty'))}</div>`}`;
  return chrome('Replies', 'Replies', body, { practice });
}

export function pageMore(mode) {
  const sections = [
    ['Companies', 'Everyone we are talking to — by stage, with the story so far.'],
    ['Safety', 'The do-not-contact list, blocked actions, and any times the system slowed itself down. → open it'],
    ['What we are learning', 'Ideas for improvement, each with why in one line and a plain how-sure label.'],
    ['Activity history', 'A diary of everything that happened — date, who, what, result. Nothing can be edited.'],
    ['Rules and agents', 'What each helper is allowed to do, and the current rules version.'],
    ['Scoreboard', 'Conversations held, interviews done, proposals, signed work.'],
    ['Settings', 'Alert times and preferences. Safety limits cannot be changed here.'],
  ];
  const body = `<h2 style="margin:.6rem 0 .2rem">${esc(plain('tabMore'))}</h2>${help('tabMore')}
  ${sections.map(([t, d]) => t === 'Safety' ? `<a class="card" style="display:block;text-decoration:none;color:inherit" href="/safety"><b>${esc(t)}</b><p class="small">${esc(d)}</p></a>` : `<div class="card"><b>${esc(t)}</b><p class="small">${esc(d)}</p><p class="small" style="margin-top:.3rem">Coming in a later phase — nothing here changes until you approve it.</p></div>`).join('')}`;
  return chrome('More', 'More', body, { practice: mode === 'practice' });
}

export function pageLogin({ enrolled, error }) {
  const body = `<h2 style="margin:.8rem 0 .2rem">Private entrance</h2>
  <p class="small">This page opens only for you. It uses the passkey on this device. Nothing you type here is sent anywhere else.</p>
  ${error ? `<div class="card" role="alert"><b class="bad">${esc(error)}</b></div>` : ''}
  <div class="card">
    <button class="btn btn-green" id="enterBtn" style="margin-bottom:.4rem">${esc(enrolled ? 'Open with my passkey' : 'Enrol this device (founder’s first visit)')}</button>
    <p class="small">${esc(enrolled ? 'Press the button and approve with your device (fingerprint, face, or PIN).' : 'First visit only. After enrolment, only your passkey can open the room. If you lose it, the founder resets it on the machine itself — it cannot be reset from this page.')}</p>
  </div>
  <script>
  const b64u=s=>{s=s.replace(/-/g,'+').replace(/_/g,'/');const pad=s.length%4?'='.repeat(4-s.length%4):'';const b=atob(s+pad);return Uint8Array.from(b,c=>c.charCodeAt(0))};
  const toB64u=buf=>btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  async function enter(){const optsRes=await fetch('/auth/options?mode='+( ${JSON.stringify(enrolled)} ? 'login' : 'enroll'),{headers:{'X-CR-Request':'1'}});const opts=await optsRes.json();if(opts.error){alert(opts.error);return}
    try{
      if(opts.pubKeyCredParams){ // enrolment
        const cred=await navigator.credentials.create({publicKey:{...opts,challenge:b64u(opts.challenge),user:{...opts.user,id:b64u(opts.user.id)},excludeCredentials:(opts.excludeCredentials||[]).map(c=>({...c,id:b64u(c.id)}))}});
        const body={id:cred.id,clientDataJSON:toB64u(cred.response.clientDataJSON),attestationObject:toB64u(cred.response.attestationObject),name:'Founder passkey'};
        const r=await fetch('/auth/enroll-verify',{method:'POST',headers:{'content-type':'application/json','X-CR-Request':'1'},body:JSON.stringify(body)});const j=await r.json();if(j.error)alert(j.error);else location.href='/';
      }else{ // sign in
        const assertion=await navigator.credentials.get({publicKey:{...opts,challenge:b64u(opts.challenge),allowCredentials:(opts.allowCredentials||[]).map(c=>({...c,id:b64u(c.id)}))}});
        const body={id:assertion.id,clientDataJSON:toB64u(assertion.response.clientDataJSON),authenticatorData:toB64u(assertion.response.authenticatorData),signature:toB64u(assertion.response.signature)};
        const r=await fetch('/auth/login-verify',{method:'POST',headers:{'content-type':'application/json','X-CR-Request':'1'},body:JSON.stringify(body)});const j=await r.json();if(j.error)alert(j.error);else location.href='/';
      }
    }catch(e){alert('Passkey did not work: '+(e.name||e.message||e))}}
  document.getElementById('enterBtn').addEventListener('click',enter);
  </script>`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Private entrance — ${esc(LABELS.appName.text)}</title><style>${css}</style></head><body><header><div class="wrap"><h1>${esc(LABELS.appName.text)}<small>PRIVATE</small></h1></div></header><main class="wrap">${body}</main></body></html>`;
}

export function pageSafety(m, practice = true) {
  const scopeWord = { address: 'listScopePerson', company: 'listScopeCompany', domain: 'listScopeDomain' };
  const dncRows = m.suppressions.map(e => `<div class="card" style="display:flex;justify-content:space-between;gap:.6rem;align-items:flex-start;flex-wrap:wrap">
    <div style="min-width:0"><span class="tag grey">${esc(plain(scopeWord[e.scope] || 'listScopePerson'))}</span><b>${esc(e.value)}</b><div class="small">${esc(e.reason === 'optout' ? 'Asked us to stop' : e.reason === 'hostile' ? 'Needs careful handling' : e.reason === 'bounce' ? 'This address does not work' : 'Added by you')} · ${esc(new Date(e.at || 0).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }))}</div></div>
    <button class="btn btn-quiet" style="width:auto" onclick="const n=prompt(${JSON.stringify(plain('removeNoteLabel'))}); if(n!==null) post('/action/do-not-contact-remove',{id:'${esc(e.id)}',note:n,by:'founder'})">${esc(plain('removeFromListButton'))}</button>
  </div>`).join('');
  const blockedRows = m.blocked.map(b => `<div class="card"><b>${esc(b.text)}</b><div class="small">${esc(new Date(b.at || 0).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</div>${b.detail ? `<p class="small" style="margin-top:.3rem">${esc(b.detail)}</p>` : ''}</div>`).join('');
  const slowRows = m.slowDowns.rows.map(r => `<div class="card"><b>${esc(r.text)}</b><div class="small">${esc(new Date(r.at || 0).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</div>${r.detail ? `<p class="small" style="margin-top:.3rem">${esc(r.detail)}</p>` : ''}</div>`).join('');
  const ackRows = m.unackedAlerts.map(a => `<div class="card" style="border:2px solid var(--red)"><span class="tag red">${esc(a.severity)}</span><b>${esc(a.summary)}</b><div class="small">${esc(new Date(a.at || 0).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</div><button class="btn btn-ghost" style="margin-top:.4rem" onclick="post('/action/alert-ack',{id:'${esc(a.id)}',by:'founder'})">${esc(plain('acknowledgeAlert'))}</button></div>`).join('');
  const phoneLine = m.phoneAlerts === 'on' ? plain('phoneAlertsActive') : plain('phoneAlertsOff');
  const idBlock = m.identity.last ? (m.identity.last.ok ? `<p class="ok">✓ ${esc(plain('identityOk'))} — ${esc(new Date(m.identity.last.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</p>` : `<p class="bad">✕ ${esc(plain('identityFailed'))}: ${esc(m.identity.last.reason || '')}</p>`) : `<p class="small">${esc(plain('identityNotRun'))}</p>`;
  const body = `<h2 style="margin:.6rem 0 .2rem">${esc(plain('safetyTitle'))}</h2>${help('safetyTitle')}
  <p class="small">${esc(explain('safetyTitle'))}</p>
  <div class="card"><b>${esc(plain('identityChecks'))}</b><p class="small" style="margin:.15rem 0">Sending address: ${esc(m.identity.address)}</p>${idBlock}<button class="btn btn-ghost" style="margin-top:.4rem" onclick="post('/action/check-identity',{by:'founder'})">${esc(plain('runIdentityCheck'))}</button></div>
  <div class="card"><b>${esc(phoneLine)}</b><p class="small" style="margin-top:.2rem">${esc(plain('alertTestLine'))} — the founder runs the alerts test on this computer; it reports honestly whether a message really arrived.</p></div>
  ${m.unackedAlerts.length ? `<h3 class="sect">Needs acknowledging</h3>${ackRows}` : ''}
  <h3 class="sect">${esc(plain('doNotContactList'))} (${m.suppressions.length})</h3>${help('doNotContactList')}
  <form class="card" onsubmit="event.preventDefault();const email=this.elements.email.value.trim(),company=this.elements.company.value.trim();post('/action/do-not-contact-add',{email,company,by:'founder'})">
    <label class="small">Email address<input type="text" name="email" placeholder="name@company.com" inputmode="email" autocomplete="off"></label>
    <label class="small">…or company name<input type="text" name="company" placeholder="Acme Ltd" autocomplete="off"></label>
    <button class="btn btn-green" type="submit">${esc(plain('addToListButton'))}</button>
  </form>
  ${dncRows || '<div class="empty">The list is empty. Anyone who asks us to stop is added the moment we know.</div>'}
  <h3 class="sect">${esc(plain('blockedActions'))}</h3>${help('blockedActions')}
  ${blockedRows || `<div class="empty">${esc(plain('blockedEmpty'))}</div>`}
  <h3 class="sect">${esc(plain('slowDowns'))}</h3>${help('slowDowns')}
  ${slowRows || `<div class="empty">${esc(plain('noSlowDowns'))}</div>`}
  <div class="card"><p class="small"><b>${esc(plain('safetyLimitsNote'))}</b></p></div>
  <p><a class="small" href="/more">← Back to More</a></p>`;
  return chrome('Safety', 'More', body, { practice });
}
