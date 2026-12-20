import test from 'node:test';
import assert from 'node:assert/strict';
import { clean, loadUsage } from './usage.js';
import { summarize, deteriorations } from './public/metrics.js';
import { createApp } from './server.js';
import { toCSV } from './public/export.js';

test('CSV preserves zeros and leaves unknown measurements blank', () => {
  const row = { date: '2026-10-19', service: 'a,"b"', region: 'west', requests: 20, errors: 0, p95_ms: null, cost_usd: null };
  const lines = toCSV([row]).trimEnd().split('\r\n');
  assert.equal(lines[0], 'date,service,region,requests,errors,p95_ms,cost_usd');
  assert.equal(lines[1], '2026-10-19,"a,""b""",west,20,0,,');
  assert.ok(toCSV([{ ...row, service: '=1+1' }]).includes("'=1+1"));
});

test('a filtered export contains only reported service-days', () => {
  const rows = loadUsage().rows.filter(r => r.service === 'web-gateway' && r.date >= '2026-10-18');
  const csv = toCSV(rows);
  assert.equal(csv.trimEnd().split('\r\n').length, 13);
  assert.doesNotMatch(csv, /2026-10-19|payments-api/);
});

test('conflicts prefer canonical spelling regardless of input order', () => {
  const row = { service: 'api', date: '2026-10-01', region: 'east', requests: 5, errors: 1, p95_ms: null, cost_usd: -2 };
  const { rows } = clean([{ ...row, service: 'API', requests: 80 }, row, row]);
  assert.deepEqual(rows, [{ ...row, cost_usd: null }]);
  assert.equal(summarize(rows).cost, null);
  assert.equal(summarize(rows).peak, null);
});

test('weight rates by volume and add costs in cents', () => {
  const summary = summarize([
    { requests: 1, errors: 1, cost_usd: 0.1 },
    { requests: 99, errors: 0, cost_usd: 0.2 }
  ]);
  assert.equal(summary.rate, 1);
  assert.equal(summary.cost, 0.3);
  assert.equal(summarize([]).rate, null);
});

test('search regresses, but incomplete weeks are skipped', () => {
  const { rows } = loadUsage();
  const end = '2026-10-30';
  const changes = deteriorations(rows, end);
  assert.deepEqual(changes.map(c => c.service), ['search']);
  assert.equal(changes[0].after.toFixed(2), '2.70');
  assert.deepEqual(deteriorations(rows.filter(r => r.date !== '2026-10-18'), end), []);
});

test('HTTP serves cleaned data and only allowlisted files', async t => {
  const server = createApp();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const get = path => fetch('http://127.0.0.1:' + server.address().port + path);
  const { rows, notes } = await (await get('/api/usage.json')).json();
  assert.equal(rows.length, 239);
  assert.equal(notes.length, 6);
  assert.equal(summarize(rows).requests, 44229319);
  assert.equal((await get('/')).status, 200);
  for (const path of ['/app.js', '/metrics.js', '/export.js']) {
    assert.match((await get(path)).headers.get('content-type'), /javascript/);
  }
  assert.equal((await get('/server.js')).status, 404);
});
