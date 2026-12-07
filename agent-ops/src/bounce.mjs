// Bounce / DSN parser — rule-based, offline, deterministic.
// Enforces: Rules §Reply handling (hard bounce → permanent suppression; soft
// bounce → retry once, then suppress), Playbook §3 build-item 3 + item 6
// (auto-reply loops: never reply to a bounce/no-reply), univers.#2 via suppression.
// No network access needed: fed raw RFC822 text (from mailbox poller or .eml drops).
const unfold = (raw) => raw.replace(/\r?\n[ \t]+/g, ' ');
export function parseRawMessage(raw) {
  const text = String(raw || '');
  const cut = text.search(/\r?\n\r?\n/);
  const head = cut === -1 ? text : text.slice(0, cut);
  const body = cut === -1 ? '' : text.slice(cut).replace(/^\r?\n\r?\n/, '');
  const headers = {};
  for (const line of unfold(head).split(/\r?\n/)) {
    const m = /^([A-Za-z-]+):\s*(.*)$/.exec(line);
    if (m) headers[m[1].toLowerCase()] = m[2].trim();
  }
  // Extract delivery-status blocks if present (multipart/report)
  const dsn = {};
  for (const m of body.matchAll(/(Final-Recipient|Action|Status|Diagnostic-Code|Remote-MTA)\s*:\s*([^\r\n\s][^\r\n]*)/gi)) {
    dsn[m[1].toLowerCase()] = m[2].trim();
  }
  return { headers, body, dsn };
}
export function classifyDelivery(parsed) {
  const h = parsed.headers || {}; const dsn = parsed.dsn || {};
  const from = (h.from || '').toLowerCase();
  const subject = (h.subject || '');
  const autoSubmitted = (h['auto-submitted'] || '').toLowerCase();
  const precedence = (h.precedence || '').toLowerCase();
  const contentType = (h['content-type'] || '').toLowerCase();
  const isAuto = (autoSubmitted && autoSubmitted !== 'no') || /auto_reply|bulk|junk/.test(precedence);
  const isDsn = /multipart\/report|delivery-status/.test(contentType) || /mailer-daemon|postmaster|mail delivery/.test(from) || dsn.action != null;
  if (isDsn) {
    const action = String(dsn.action || '').toLowerCase();
    const status = String(dsn.status || '');
    const hard = action === 'failed' || /^5\./.test(status) || /fail|undeliver/i.test(subject);
    const soft = !hard && (/^4\./.test(status) || action === 'delayed');
    return { kind: hard ? 'hard_bounce' : soft ? 'soft_bounce' : 'bounce_unknown', action, status, diagnostic: dsn['diagnostic-code'] || '', recipient: (dsn['final-recipient'] || '').replace(/^[a-z]+;/i, '').trim() };
  }
  if (isAuto) {
    const ooo = /out of office|ooo|on leave|away|vacation|automatic reply/i.test(subject + ' ' + (h['x-autoreply'] ? 'ooo' : ''));
    return { kind: 'auto_reply', autoReply: true, returnDate: (() => { const m = /return(?:ing)?(?: on| about)?\s*([A-Za-z0-9 ,-]{4,30})/i.exec(parsed.body)?.[1]?.trim().replace(/[.,;]+$/, '') || null; return m && !Number.isNaN(Date.parse(m)) ? new Date(m).toISOString() : null; })(), subject };
  }
  return { kind: 'not_bounce' };
}
export function decideBounce(lead, classified) {
  if (classified.kind === 'hard_bounce') return { action: 'suppress_permanent', reason: 'hard_bounce' };
  if (classified.kind === 'soft_bounce') {
    const prior = Number(lead?.soft_bounces || 0);
    return prior >= 1 ? { action: 'suppress_permanent', reason: 'soft_bounce_limit', prior } : { action: 'retry_once', reason: 'soft_bounce', prior };
  }
  return { action: 'ignore' };
}
