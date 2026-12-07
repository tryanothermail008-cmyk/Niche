export function parseCsv(text) {
  const rows = []; let cur = ['']; let inQuotes = false; let row = [];
  const pushCell = () => { row.push(cur.join('')); cur = ['']; };
  const pushRow = () => { if (row.length) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') { if (text[i + 1] === '"') { cur.push('"'); i++; } else inQuotes = false; } else cur.push(c);
    } else if (c === '"') inQuotes = true;
    else if (c === ',') pushCell();
    else if (c === '\n') { pushCell(); pushRow(); }
    else if (c !== '\r') cur.push(c);
  }
  if (cur.join('').length || row.length) { pushCell(); pushRow(); }
  if (!rows.length) return [];
  const headers = rows[0].map(h => h.trim());
  return rows.slice(1).filter(r => r.some(x => String(x).trim().length)).map(r => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? '').trim()])));
}
