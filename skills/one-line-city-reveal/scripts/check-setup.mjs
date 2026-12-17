#!/usr/bin/env node
// First-run setup check: are the tools this skill needs installed?
// Usage: node scripts/check-setup.mjs [--route builtin|hyperframes] [--chrome <path>] [--ffmpeg <path>]
// Finds Chrome and FFmpeg exactly the way render.mjs does (same paths, same CHROME_PATH / FFMPEG_PATH).
// Prints one line per tool (OK / MISSING / OPTIONAL) and exits 0 when everything required is there, 1 otherwise.
// Read-only: installs nothing and writes no files.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const MIN_NODE = 22;
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const route = opt('--route') || 'builtin';
const rows = [];
let missing = 0;
const add = (status, tool, detail) => { rows.push(`${status.padEnd(8)} ${tool.padEnd(8)} ${detail}`); if (status === 'MISSING') missing++; };

// Node.js
const major = Number(process.versions.node.split('.')[0]);
if (major >= MIN_NODE) add('OK', 'node', `v${process.versions.node}`);
else add('MISSING', 'node', `v${process.versions.node} is too old; need ${MIN_NODE} or newer (render.mjs uses the built-in WebSocket)`);

// Browser (same search order as render.mjs findChrome)
function findChrome() {
  const c = [opt('--chrome'), process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
  for (const p of c) if (fs.existsSync(p)) return p;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']) {
    const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [name], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim()) return r.stdout.trim().split('\n')[0];
  }
  return null;
}
const chrome = findChrome();
if (chrome) add('OK', 'browser', chrome);
else add('MISSING', 'browser', 'no Google Chrome, Chromium or Microsoft Edge found (needed for the text-fit check and the built-in renderer)');

// FFmpeg (same lookup as render.mjs findFfmpeg)
const ffPath = opt('--ffmpeg') || process.env.FFMPEG_PATH || 'ffmpeg';
const ff = spawnSync(ffPath, ['-version'], { encoding: 'utf8' });
if (ff.status === 0) add('OK', 'ffmpeg', (ff.stdout.split('\n')[0] || '').replace(/ Copyright.*/, ''));
else add('MISSING', 'ffmpeg', 'not found (needed to encode the MP4 on both render routes)');

// HyperFrames runs through npx; only checked when that route is chosen.
const npx = spawnSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['--version'], { encoding: 'utf8', shell: process.platform === 'win32' });
if (route === 'hyperframes') {
  if (npx.status === 0) add('OK', 'npx', `v${npx.stdout.trim()} (HyperFrames is fetched on first use; needs internet once)`);
  else add('MISSING', 'npx', 'not found; it ships with Node.js, so reinstall Node.js');
} else {
  add('OPTIONAL', 'npx', npx.status === 0 ? `v${npx.stdout.trim()} (only for the HyperFrames route)` : 'not found (only for the HyperFrames route)');
}

console.log(`Setup check (${process.platform}, route: ${route})`);
for (const r of rows) console.log(r);
console.log(missing ? `RESULT: ${missing} missing` : 'RESULT: ready');
process.exit(missing ? 1 : 0);
