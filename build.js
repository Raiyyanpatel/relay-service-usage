import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { loadUsage } from './usage.js';

mkdirSync('dist/api', { recursive: true });
cpSync('public', 'dist', { recursive: true });
writeFileSync('dist/api/usage.json', JSON.stringify(loadUsage()));

// A returning visitor may still have the previous scripts cached by Pages.
// Version the assets from their contents so unchanged builds stay identical.
function version(file) {
  const content = readFileSync('dist/' + file);
  return createHash('sha256').update(content).digest('hex').slice(0, 12);
}

function linkAssets(file, assets) {
  let source = readFileSync('dist/' + file, 'utf8');
  for (const asset of assets) {
    source = source.replaceAll('./' + asset, './' + asset + '?v=' + version(asset));
  }
  writeFileSync('dist/' + file, source);
}

linkAssets('app.js', ['metrics.js', 'export.js', 'api/usage.json']);
linkAssets('index.html', ['app.js', 'style.css']);
