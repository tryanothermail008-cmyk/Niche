(function () {
'use strict';
// ---- ITECH booking configuration ----
// Fill whichever channels you use, then redeploy. Leave blank = hidden.
const ITECH = {
  person: 'Olabode Ilesanmi',
  company: 'ITECH GROUPS NIGERIA',
  displayPhone: '+234 810 757 0878',   // shown publicly
  whatsappNumber: '2348107570878',     // wa.me target (same line)
  receivingEmail: '',                  // deliberately blank: no public email on the page
};
// --------------------------------------
const clamp01 = x => Math.max(0, Math.min(1, x));
const $ = id => document.getElementById(id) || { style: {}, textContent: '', innerHTML: '', value: '', selectedOptions: [{ text: '' }], addEventListener: function () {}, querySelector: function () { return null; } };
function computeScore() {
  const w = Math.max(0, Math.min(4, parseInt($('turnover').value, 10))) * 3; // organisational weight
  const v = parseInt($('volume').value, 10);       // 0-3
  const r = parseInt($('rejected').value, 10);     // 0-3
  const c = parseInt($('credits').value, 10);      // 0-2
  const m = parseInt($('mbs').value, 10);          // 2 worst, 0 best
  const vol = [8, 16, 24, 32][v];
  const rej = [0, 10, 20, 28][r];
  const cred = [0, 12, 20][c];
  const mbs = [0, 12, 22][m];
  const raw = clamp01((w + vol + rej + cred + mbs) / 100) * 100;
  return Math.round(raw);
}
function riskLines() {
  const lines = [];
  const rej = parseInt($('rejected').value, 10);
  const cred = parseInt($('credits').value, 10);
  const mbs = parseInt($('mbs').value, 10);
  const t = parseInt($('turnover').value, 10);
  if (rej >= 2) lines.push('Rejections ≥5% — you are leaking cash and likely burning weeks of working capital.');
  else if (rej === 1) lines.push('Early TIN/MBS rejections — cheap to fix now, expensive after January 2027.');
  if (cred === 2) lines.push('Repeated credit loss — recoverability audit is your fastest ROI (15–30% success fee, capped).');
  else if (cred === 1) lines.push('Unverified credit ledger — we reconcile WHT/VAT credits against Rev360 records.');
  if (mbs >= 2) lines.push('MBS not live — you are outside the mandate today; enforcement clock is running.');
  else if (mbs === 1) lines.push('MBS registered/integrating — TIN-master cleanup is the highest-leverage step now.');
  if (t >= 2) lines.push('You sit in the enforcement window — a rejected invoice costs you the VAT input credit too (NTA s.156).');
  if (!lines.length) lines.push('Looks relatively clean on paper — a 1-day file check confirms it; cheap insurance.');
  return lines;
}
function showResult() {
  const score = computeScore();
  const fill = $('meterFill'); fill.style.width = score + '%';
  $('scoreLabel').textContent = 'Exposure Index: ' + score + '/100';
  $('riskList').innerHTML = riskLines().map(l => '<li>' + l + '</li>').join('');
  const band = $('band');
  if (score >= 65) { band.textContent = 'SEVERE — likely leaks today'; band.className = 'band band-high'; }
  else if (score >= 35) { band.textContent = 'MODERATE — fix before enforcement'; band.className = 'band band-med'; }
  else { band.textContent = 'LOW — verify and insure'; band.className = 'band band-low'; }
  renderExposure();
  $('result').style.display = 'block';
  try { $('result').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
  catch (e) { try { window.scrollTo(0, $('result').offsetTop - 20); } catch (e2) { /* never break the page */ } }
}
$('quiz').addEventListener('submit', function (e) { e.preventDefault(); showResult(); });
// Belt and braces: some in-app browsers (WhatsApp/Instagram/Facebook webviews, old Samsung
// Internet) swallow form submit events from a submit button. The button also triggers the
// result directly, so one tap always produces an answer.
const submitBtn = $('quiz').querySelector('button[type="submit"]');
if (submitBtn) submitBtn.addEventListener('click', function (e) { e.preventDefault(); showResult(); });
function fmtNgn(n) {
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n >= 1e9) return '₦' + (n / 1e9).toFixed(1) + 'bn';
  if (n >= 1e6) return '₦' + (n / 1e6).toFixed(1) + 'm';
  return '₦' + Math.round(n).toLocaleString();
}
function exposureNgn() {
  const annualLow = [0, 100000000, 1000000000, 5000000000, 20000000000][parseInt($('turnover').value, 10)]; // band lower bounds; 0 under ₦100m
  const rejRate = [0, 0.025, 0.10, 0.15][parseInt($('rejected').value, 10)]; // <5% · 5–15% · 15%+ conservative midpoints
  if (!annualLow || !rejRate) return null;
  const monthly = annualLow / 12 * 0.075 * rejRate;
  return { monthly: fmtNgn(monthly), yearly: fmtNgn(monthly * 12) };
}
function renderExposure() {
  const el = $('exposureNgn');
  const ex = exposureNgn();
  if (!ex) { el.style.display = 'none'; return null; }
  el.innerHTML = '≈ ' + ex.monthly + ' of input VAT at risk per month (≈ ' + ex.yearly + ' a year)<small>Illustrative only: band-low turnover ÷ 12 × 7.5% VAT × your rejection rate. Not a liability forecast, not advice — your workpapers decide the real number.</small>';
  el.style.display = 'block';
  return ex;
}
function buildMailBody() {
  const score = $('scoreLabel').textContent.replace('Exposure Index: ', '');
  return [
    'ITECH — 60-second NRS exposure check',
    'Name: ' + ($('leadName').value || ''),
    'Role: ' + ($('leadRole').value || ''),
    'Company: ' + ($('leadCompany').value || ''),
    'Exposure Index: ' + score,
    (function(){ const ex = exposureNgn(); return ex ? 'VAT at risk (illustrative): ' + ex.monthly + '/month (' + ex.yearly + '/yr)' : 'VAT at risk (illustrative): n/a at these answers'; })(),
    'Answers:',
    '  Turnover: ' + $('turnover').selectedOptions[0].text,
    '  Invoices/mo: ' + $('volume').selectedOptions[0].text,
    '  Rejections: ' + $('rejected').selectedOptions[0].text,
    '  Credit losses: ' + $('credits').selectedOptions[0].text,
    '  MBS status: ' + $('mbs').selectedOptions[0].text,
    '  Sector: ' + $('sector').value,
    'Note: ' + ($('leadNote').value || '—'),
    '',
    'Please send me the one-page exposure audit and propose a 15-minute call.'
  ].join('\n');
}
function leadError(msg, el) {
  const note = $('sentNote');
  if (note) { note.textContent = msg; note.style.color = '#b91c1c'; note.style.display = 'block'; }
  try { if (el) el.focus(); } catch (e) { /* never break the page */ }
}
$('bookBtn').addEventListener('click', function () {
  const consent = $('leadConsent'); const err = $('consentError');
  if (consent && !consent.checked) { err.style.display = 'block'; consent.focus(); return; }
  if (err) err.style.display = 'none';
  // Same validation the browser used to run silently on hidden fields — now visible and ours.
  const name = String($('leadName').value || '').trim();
  const company = String($('leadCompany').value || '').trim();
  const email = String($('leadEmail').value || '').trim();
  if (!name) return leadError('Add your name so the audit is addressed to you.', $('leadName'));
  if (!company) return leadError('Add your company so we can pull the right records.', $('leadCompany'));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) return leadError('Add a work email we can reply to (name@company.com).', $('leadEmail'));
  const note0 = $('sentNote'); if (note0) note0.style.color = '';
  const msg = buildMailBody();
  if (ITECH.whatsappNumber) {
    const url = 'https://wa.me/' + ITECH.whatsappNumber + '?text=' + encodeURIComponent(msg);
    let opened = null;
    try { opened = window.open(url, '_blank', 'noopener'); } catch (e) { opened = null; }
    if (!opened) {
      // Popup blocked (common on phones / in-app browsers): go there in this tab instead.
      $('sentNote').style.color = '';
      $('sentNote').textContent = 'Opening WhatsApp with your result — just hit send.';
      $('sentNote').style.display = 'block';
      try { window.location.href = url; return; } catch (e) { /* fall through to copy */ }
    }
    $('sentNote').style.color = '';
    $('sentNote').textContent = 'Opening WhatsApp with your result — just hit send.';
  } else {
    navigator.clipboard.writeText(msg).catch(() => {});
    $('sentNote').style.color = '';
    $('sentNote').textContent = 'Result copied to clipboard. Send it to ITECH via WhatsApp at ' + ITECH.displayPhone + '.';
  }
  $('sentNote').style.display = 'block';
});
(function wireWhatsApp() {
  const n = (ITECH.whatsappNumber || '').replace(/\D/g, '');
  const num = n || '2348107570878';
  const wa = $('waCta');
  if (wa) { wa.href = 'https://wa.me/' + num + '?text=' + encodeURIComponent('Hello Olabode — I used the 60-second ITECH exposure check and want the one-page audit for my company.'); wa.style.display = 'block'; }
  if (!ITECH.whatsappNumber) ITECH.whatsappNumber = num; // prefilled result must work too
})();

})();
