// ITECH — cookie-less CTA measurement on top of Vercel Web Analytics.
// Loaded with `defer` BEFORE /_vercel/insights/script.js so the queue below
// exists when the insights script drains it. No cookies, no personal data:
// event payloads carry the page path only — never form contents or PII.
//
// NOTE: page views are tracked on all plans. CUSTOM EVENTS shown in the
// Vercel dashboard are a Pro/Enterprise Web Analytics feature — on the
// Hobby plan these calls are accepted by the queue but not recorded.
// (No interstitial redirect pages are used: we will not add a hop in
// front of the WhatsApp CTA just to buy measurement.)
(function () {
  'use strict';

  // Documented HTML snippet for Web Analytics: queue until script.js loads.
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };

  function track(name) {
    try {
      window.va('event', { name: name, data: { page: window.location.pathname } });
    } catch (e) { /* analytics must never break the page */ }
  }

  var page = window.location.pathname;

  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('a[href*="wa.me"], [data-track], #bookBtn') : null;
    if (!t) return;
    if (t.id === 'bookBtn') return track('audit_request');            // homepage one-page-audit CTA
    var name = t.getAttribute && t.getAttribute('data-track');
    if (name) return track(name);                                     // explicit opt-in per element
    if (t.getAttribute && (t.getAttribute('href') || '').indexOf('wa.me') !== -1) return track('cta_whatsapp');
  }, { passive: true });

  // Exposure check completed (homepage quiz) — top-of-funnel signal.
  document.addEventListener('submit', function (e) {
    if (e.target && e.target.id === 'quiz') track('exposure_check_completed');
  }, { passive: true });
})();
