import { readFileSync } from 'node:fs';

export function clean(input) {
  const records = new Map();
  const notes = [];
  // Prefer the source's standard lowercase spelling on conflicting keys.
  const priority = r => Number(r.service !== r.service.toLowerCase());
  for (const row of [...input].sort((a, b) => priority(a) - priority(b))) {
    const service = row.service.toLowerCase();
    const key = [row.date, service, row.region].join('/');
    const previous = records.get(key);
    if (previous) {
      const same = ['requests', 'errors', 'p95_ms', 'cost_usd'].every(k => previous[k] === row[k]);
      notes.push(same ? `${row.date} · Removed a duplicate for ${service}.`
        : `${row.date} · Excluded conflicting ${row.service} row. Kept the first standard spelling (${service}).`);
      continue;
    }
    records.set(key, { ...row, service });
  }
  const rows = [...records.values()].sort((a, b) => a.date.localeCompare(b.date));
  for (const row of rows) {
    if (row.cost_usd < 0) {
      notes.push(`${row.date} · Excluded negative ${row.service} cost ($${row.cost_usd}) pending verification.`);
      row.cost_usd = null;
    }
    if (row.p95_ms == null) notes.push(`${row.date} · ${row.service} has no p95 reading.`);
  }
  const services = new Set(rows.map(r => r.service));
  for (const date of new Set(rows.map(r => r.date))) {
    const present = new Set(rows.filter(r => r.date === date).map(r => r.service));
    for (const service of services) {
      if (!present.has(service)) notes.push(`${date} · No ${service} record. Totals cover reported traffic only.`);
    }
  }
  return { rows, notes: notes.sort() };
}

export function loadUsage() {
  return clean(JSON.parse(readFileSync(new URL('./service-usage.json', import.meta.url), 'utf8')));
}
