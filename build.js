import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { loadUsage } from './usage.js';

mkdirSync('dist/api', { recursive: true });
cpSync('public', 'dist', { recursive: true });
writeFileSync('dist/api/usage.json', JSON.stringify(loadUsage()));
