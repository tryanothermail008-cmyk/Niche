/* ITECH — NRS penalty exposure calculator (NTAA 2025 ss.103/104)
 * All maths here is illustrative and editable. Sources: NTAA 2025 ss.103/104 as
 * summarised in public Tax Digests (TEMPLARS, OALP, Rev360 policy notes, Dec 2026).
 * Not legal or tax advice. NRS and CBN decide the real numbers. */
'use strict';
var naira = function (n) { return '\u20a6' + Math.round(n).toLocaleString(); };
var $ = function (id) { return document.getElementById(id); };
var daysBetween = function (fromISO, toDate) {
  var from = new Date(fromISO + 'T00:00:00Z');
  var to = new Date(toDate.toISOString().slice(0, 10) + 'T00:00:00Z');
  return Math.max(0, Math.floor((to - from) / 86400000));
};
var cohortDays = { large: null, medium: null, emerging: null }; // filled on load from fixed dates
var state = { cohort: 'large', days: 0, months: 0 };

function fillCohorts() {
  var today = new Date();
  state.cohort = 'large';
  cohortDays.large = daysBetween('2026-07-01', today);   // large-taxpayer enforcement opened 1 Jul 2026
  cohortDays.medium = daysBetween('2027-01-01', today);  // enforcement window opens Jan 2027
  cohortDays.emerging = daysBetween('2028-01-01', today);// enforcement from Jan 2028
  applyCohort('large');
}
function applyCohort(which) {
  state.cohort = which;
  var d = cohortDays[which] || 0;
  $('days').value = d;
  $('months').value = d > 0 ? Math.max(1, Math.round(d / 30.44)) : 0;
  compute();
}
function mpr() { var v = parseFloat($('mpr').value); return Number.isFinite(v) ? v : 27.5; }
function monthlyVat() {
  var vat = parseFloat($('monthlyVat').value);
  if (Number.isFinite(vat) && vat > 0) return vat;
  var turnover = parseFloat($('monthlyTurnover').value);
  return Number.isFinite(turnover) && turnover > 0 ? turnover * 0.075 : 0;
}
function compute() {
  var days = Math.max(0, parseInt($('days').value, 10) || 0);
  var months = Math.max(0, parseInt($('months').value, 10) || 0);
  var vat = monthlyVat();
  state.days = days; state.months = months;

  // NTAA s.103 — failure to deploy/allow e-invoicing technology: ₦1,000,000 first day + ₦10,000/day after
  var s103 = days > 0 ? 1000000 + (days - 1) * 10000 : 0;

  // NTAA s.104 — unfiscalised supplies: ₦200,000 + 100% of tax due + interest at MPR
  var taxDue = months * vat;                       // 100% of tax due
  var interest = taxDue * (mpr() / 100) * (months + 1) / 24; // simple interest, month-by-month accrual average
  var s104 = vat > 0 ? 200000 + taxDue + interest : 0;

  var inputVatDenied = vat; // NTA s.156: non-MBS supplier invoices risk input-credit denial — cash loss, excluded from total

  $('s103first').textContent = days > 0 ? naira(1000000) : naira(0);
  $('s103days').textContent = days > 1 ? (days - 1) + ' × ' + naira(10000) : (days === 1 ? 'no extra days' : '0 days');
  $('s103total').textContent = naira(s103);
  $('s104fixed').textContent = vat > 0 ? naira(200000) : naira(0);
  $('s104tax').textContent = vat > 0 ? months + ' mo × ' + naira(vat) + ' = ' + naira(taxDue) : 'enter VAT or turnover';
  $('s104interest').textContent = vat > 0 ? naira(interest) + ' (MPR ' + mpr().toFixed(1) + '%)' : naira(0);
  $('s104total').textContent = naira(s104);
  $('grandTotal').textContent = naira(s103 + s104);
  $('inputVatNote').textContent = inputVatDenied > 0
    ? 'Separately, ≈ ' + naira(inputVatDenied) + ' of input VAT per month can be denied on non-MBS supplier invoices (NTA s.156) — cash you lose that is no one’s penalty to refund.'
    : 'NTA s.156 input-VAT denial not estimated — enter your average monthly VAT to see the figure.';
  $('cohortNote').textContent = state.cohort === 'large'
    ? 'Large taxpayers (≥ ₦5bn): enforcement opened 1 July 2026.'
    : state.cohort === 'medium'
      ? 'Medium (₦1–5bn): enforcement window opens Jan–Mar 2027. Zero s.103 accrual before the window — but exposure accrues from day one inside it.'
      : 'Emerging (< ₦1bn): go-live Jul 2027, enforcement from Jan 2028. The fix is cheapest now.';

  var msg = 'ITECH penalty calculator (NTAA 2025): cohort=' + state.cohort + ', days=' + days + ', months=' + months
    + ', avg monthly VAT=' + naira(vat) + ', MPR=' + mpr().toFixed(1) + '%. Estimated s.103=' + naira(s103)
    + ', s.104=' + naira(s104) + ', total≈' + naira(s103 + s104) + '. Please send me the one-page recovery audit.';
  $('waCta').setAttribute('href', 'https://wa.me/2348107570878?text=' + encodeURIComponent(msg));
}

['days', 'months', 'monthlyVat', 'monthlyTurnover', 'mpr'].forEach(function (id) {
  var el = $(id);
  el.addEventListener('input', compute);
  el.addEventListener('change', compute);
});
document.querySelectorAll('[data-cohort]').forEach(function (btn) {
  btn.addEventListener('click', function () { applyCohort(btn.getAttribute('data-cohort')); });
});
fillCohorts();
