export function summarize(rows) {
  let requests = 0, errors = 0, cents = 0, missingCost = 0, peak = null;
  for (const row of rows) {
    requests += row.requests;
    errors += row.errors;
    if (row.cost_usd == null) missingCost++;
    else cents += Math.round(row.cost_usd * 100);
    if (row.p95_ms != null && (peak == null || row.p95_ms > peak)) peak = row.p95_ms;
  }
  return {
    requests, errors, peak, missingCost,
    rate: requests ? 100 * errors / requests : null,
    cost: rows.length > missingCost ? cents / 100 : null
  };
}

// Require complete adjacent weeks so a missing day cannot drive the comparison.
export function deteriorations(rows, end) {
  const offset = days => new Date(Date.parse(end) - days * 86400000).toISOString().slice(0, 10);
  const start = offset(13), split = offset(6);
  const changes = [];
  for (const service of new Set(rows.map(row => row.service))) {
    const window = rows.filter(r => r.service === service && r.date >= start && r.date <= end);
    if (new Set(window.map(r => r.date)).size !== 14) continue;
    const before = summarize(window.filter(r => r.date < split)).rate;
    const after = summarize(window.filter(r => r.date >= split)).rate;
    if (before != null && after != null && after - before >= 0.5) {
      changes.push({ service, before, after });
    }
  }
  return changes.sort((a, b) => (b.after - b.before) - (a.after - a.before));
}
