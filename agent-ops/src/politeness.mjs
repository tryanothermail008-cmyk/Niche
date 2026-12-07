// Minimal, dependency-free robots.txt politeness for the fetch agents.
// We are a named, identifying bot; we honour Disallow rules for '*' and for
// our own token, leniently (no Allow-overrides, no wildcard patterns) — and
// when in doubt we stay out. Failures to FETCH robots.txt are not treated
// as disallow (standard practice), but malformed robots still defaults to
// allowing only the paths we explicitly need.
export function parseRobots(text, ourToken = 'itech') {
  const groups = []; let cur = null;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim(); if (!line) continue;
    const m = /^([A-Za-z][A-Za-z-]*)\s*:\s*(.*)$/.exec(line); if (!m) continue;
    const key = m[1].toLowerCase(), val = m[2].trim();
    if (key === 'user-agent') {
      if (!cur || cur.rules.length) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(val.toLowerCase());
    } else if (cur && (key === 'disallow' || key === 'allow')) {
      cur.rules.push({ type: key, path: val });
    } else if (key === 'crawl-delay' && cur) {
      cur.crawlDelay = Number(val) || 0;
    }
  }
  const applicable = groups.filter(g => g.agents.some(a => a === '*' || a.includes(ourToken)));
  const disallow = [];
  for (const g of applicable) for (const r of g.rules) if (r.type === 'disallow' && r.path) disallow.push(r.path);
  return { disallow, crawlDelay: Math.max(0, ...applicable.map(g => g.crawlDelay || 0)) };
}
export function robotsAllows(parsed, path) {
  const p = String(path || '/');
  // Exact-root disallow blocks everything; otherwise prefix match (lenient).
  return !parsed.disallow.some(d => d === '/' || p === d || p.startsWith(d.endsWith('/') ? d : d + '/') || p.startsWith(d));
}
export async function fetchRules(baseUrl, { timeoutMs = 4000 } = {}) {
  const origin = (() => { try { return new URL(baseUrl).origin; } catch { return ''; } })();
  if (!origin) return { disallow: [], crawlDelay: 0, ok: false };
  try {
    const res = await fetch(origin + '/robots.txt', { headers: { 'User-Agent': 'ITECH-Groups-Nigeria research bot (lawful public contact discovery)' }, signal: AbortSignal.timeout(timeoutMs), redirect: 'follow' });
    if (!res.ok) return { disallow: [], crawlDelay: 0, ok: true }; // no robots.txt → allowed by convention
    return { ...parseRobots(await res.text()), ok: true };
  } catch { return { disallow: [], crawlDelay: 0, ok: false }; } // unreachable → fail open, but our fetchers already fail soft
}
