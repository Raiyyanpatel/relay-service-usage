# Relay · Service overview

[Open the dashboard](https://raiyyanpatel.github.io/relay-service-usage/)

**Start with search.** Its error rate rose from 0.84% on Oct 17–23 to 2.70% on Oct 24–30. On Oct 30 it recorded 9,911 errors and a daily p95 of 1,389 ms. Check search logs and deployments around Oct 21, when the sustained increase began. The dataset cannot establish a cause.

## Run locally

With Node.js 20+ installed, run `npm start` from the repository root and open http://127.0.0.1:3000. No install, credentials or database required. Set PORT to change ports.

- `npm test` checks cleanup, arithmetic, weekly comparisons and the HTTP server.
- `GET /api/usage.json` returns cleaned daily rows and a list of data notes. The server loads the supplied JSON once at startup. Restart after changing it.
- `npm run build` writes a static copy to dist/ for GitHub Pages. The hosted demo reads a snapshot produced by the same cleaning function as the local API.

## How to read the dashboard

Choose **Inspect service** to isolate the largest weekly increase. Click a metric to switch the chart, then hover or use the arrow keys on the chart to inspect individual dates. Service and date filters affect the whole dashboard. Search narrows just the table.

- Error rate is total errors divided by total requests. This gives every request equal weight. A service needs all 14 days ending on the selected date to qualify for comparison. A rise of at least half a percentage point triggers a flag. This is a triage heuristic, not an agreed service target.
- Peak daily p95 is the highest reported daily p95. Computing a true percentile across days would require distributions or raw timings.
- Spend adds known amounts in integer cents. The negative search charge on Oct 9 might be a credit or a sign error. It stays unknown until verified.

## Data decisions

The input contains 241 records for October 2026. The API retains 239 service-days across 8 services, totaling 44,229,319 requests, 167,518 errors and $16,713.25 in known spend.

1. Key by date, lowercase service and region. Drop the repeated Oct 12 payments-api record.
2. On Oct 19 two payment rows disagree. Prefer the standard lowercase spelling and exclude the mixed-case row. Web-gateway is missing that day. Leave the gap visible instead of assigning the extra row to it.
3. Keep traffic for media-resize on Oct 5 and auth-api on Oct 15 despite absent latency. Unknown measurements remain null. Amber dots highlight partial coverage.

The UI assumes one region per service as observed here. With more time, add a source reconciliation step to confirm ambiguous records and credits before they affect reporting.

## Code map

- usage.js cleans source records and records decisions. server.js exposes the API and serves the page.
- public/metrics.js contains the pure aggregation and comparison functions.
- public/app.js filters the small dataset in memory and renders the chart and table.

Built with Codex for the ID8NXT take-home. Codex implemented the API, dashboard and tests and helped verify the results.
