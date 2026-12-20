import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { loadUsage } from './usage.js';

const files = new Map([
  ['/', 'text/html'], ['/index.html', 'text/html'], ['/style.css', 'text/css'],
  ['/app.js', 'text/javascript'], ['/metrics.js', 'text/javascript'],
  ['/export.js', 'text/javascript']
]);

export function createApp() {
  const usage = JSON.stringify(loadUsage());
  return createServer(async (req, res) => {
    const path = req.url.split('?')[0];
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    }
    if (path === '/api/usage.json') {
      return res.writeHead(200, { 'Content-Type': 'application/json' }).end(usage);
    }
    if (!files.has(path)) return res.writeHead(404).end('Not found');
    try {
      const body = await readFile(new URL('./public' + (path === '/' ? '/index.html' : path), import.meta.url));
      res.writeHead(200, { 'Content-Type': files.get(path) + '; charset=utf-8' }).end(body);
    } catch {
      res.writeHead(500).end('Unable to load dashboard');
    }
  });
}


