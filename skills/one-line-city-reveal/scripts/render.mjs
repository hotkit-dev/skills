#!/usr/bin/env node
// Render a scene folder made by create.mjs to MP4, export still frames, or check text fit.
// Needs Node.js 22+ (built-in WebSocket), Google Chrome / Chromium / Edge, and FFmpeg for MP4.
// Usage:
//   node scripts/render.mjs <scene-dir> --check                      # text fit + overlap check, no files written
//   node scripts/render.mjs <scene-dir> --frames 0,4500,8900         # PNG stills next to the scene folder
//   node scripts/render.mjs <scene-dir> --output out.mp4 [--resolution 1080p|4k] [--fps 30] [--crf 18]
//   node scripts/render.mjs <scene-dir> --output part.mp4 --from 0 --to 225   # frames [from, to) only, for split renders
//   node scripts/render.mjs <scene-dir> --measure [--slots a,b] [--max 400]   # pack authors: longest text each slot holds
// Options: --chrome <path> (or CHROME_PATH), --ffmpeg <path> (or FFMPEG_PATH), --no-check
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

function fail(msg) { console.error(`error: ${msg}`); process.exit(1); }

const argv = process.argv.slice(2);
if (!argv.length || argv[0] === '--help' || argv[0] === '-h') {
  const head = fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1);
  console.log(head.slice(0, head.findIndex((l) => !l.startsWith('//'))).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(0);
}
const dir = path.resolve(argv[0]);
const o = { check: false, noCheck: false, resolution: '1080p' };
for (let i = 1; i < argv.length; i++) {
  const a = argv[i];
  const next = () => { if (i + 1 >= argv.length) fail(`${a} needs a value`); return argv[++i]; };
  if (a === '--check') o.check = true;
  else if (a === '--measure') o.measure = true;
  else if (a === '--slots') o.slots = next().split(',').map((x) => x.trim()).filter(Boolean);
  else if (a === '--max') o.max = Number(next());
  else if (a === '--from') o.from = Number(next());
  else if (a === '--to') o.to = Number(next());
  else if (a === '--no-check') o.noCheck = true;
  else if (a === '--frames') o.frames = next().split(',').map(Number);
  else if (a === '--output') o.output = path.resolve(next());
  else if (a === '--resolution') o.resolution = next();
  else if (a === '--fps') o.fps = Number(next());
  else if (a === '--crf') o.crf = Number(next());
  else if (a === '--chrome') o.chrome = next();
  else if (a === '--ffmpeg') o.ffmpeg = next();
  else fail(`Unknown option ${a}`);
}
if (!fs.existsSync(path.join(dir, 'index.html'))) fail(`${dir} has no index.html. Run scripts/create.mjs first.`);
if (!o.check && !o.frames && !o.output && !o.measure) fail('Pass --check, --frames, --output or --measure.');
if (!['1080p', '4k'].includes(o.resolution)) fail('--resolution must be 1080p or 4k');
for (const k of ['from', 'to', 'max']) if (o[k] != null && !(Number.isInteger(o[k]) && o[k] >= 0)) fail(`--${k} must be a whole number >= 0`);
if ((o.from != null || o.to != null) && !o.output) fail('--from/--to only work with --output.');
if ((o.slots || o.max != null) && !o.measure) fail('--slots/--max only work with --measure.');
if (typeof WebSocket === 'undefined') fail('Node.js 22 or newer is required (built-in WebSocket).');
const scene = fs.existsSync(path.join(dir, 'scene.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'scene.json'), 'utf8')) : {};

function findChrome() {
  const c = [o.chrome, process.env.CHROME_PATH,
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
  fail('Chrome, Chromium or Edge not found. Install one or pass --chrome <path>.');
}

function findFfmpeg() {
  const p = o.ffmpeg || process.env.FFMPEG_PATH || 'ffmpeg';
  const r = spawnSync(p, ['-version'], { encoding: 'utf8' });
  if (r.status !== 0) fail('FFmpeg not found. Install it or pass --ffmpeg <path>.');
  return p;
}

async function launch() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'scene-render-'));
  const proc = spawn(findChrome(), ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio',
    '--allow-file-access-from-files', '--force-color-profile=srgb', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    const t = setTimeout(() => reject(new Error('Chrome did not start within 20 s')), 20000);
    proc.stderr.on('data', (d) => {
      buf += d;
      const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf);
      if (m) { clearTimeout(t); resolve(m[1]); }
    });
    proc.on('exit', (code) => reject(new Error(`Chrome exited (${code}): ${buf.slice(-400)}`)));
  });
  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    }
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params, sessionId }));
  });
  const exited = new Promise((r) => proc.once('exit', r));
  // Ask Chrome to quit (closes its helper processes too), then force it; drop every handle so Node can exit.
  const close = async () => {
    for (const { reject } of pending.values()) reject(new Error('browser closed'));
    pending.clear();
    try { ws.send(JSON.stringify({ id: ++id, method: 'Browser.close' })); } catch {}
    const wait = (ms) => Promise.race([exited, new Promise((r) => setTimeout(r, ms).unref())]);
    if (proc.exitCode === null && proc.signalCode === null) await wait(3000);
    if (proc.exitCode === null && proc.signalCode === null) { proc.kill('SIGKILL'); await wait(2000); }
    try { ws.close(); } catch {}
    proc.stderr.destroy();
    proc.unref();
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  };
  return { send, close };
}

async function evaluate(send, sid, expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, sid);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}

const browser = await launch();
const { send } = browser;
let ff = null;
try {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId: sid } = await send('Target.attachToTarget', { targetId, flatten: true });
  const meta0 = { width: scene.width || 1920, height: scene.height || 1080 };
  const scale = o.resolution === '4k' ? 2 : 1;
  await send('Emulation.setDeviceMetricsOverride', { width: meta0.width, height: meta0.height, deviceScaleFactor: scale, mobile: false }, sid);
  await send('Page.enable', {}, sid);
  const url = pathToFileURL(path.join(dir, 'index.html')).href + '?render=1';
  await send('Page.navigate', { url }, sid);
  const t0 = Date.now();
  while (!(await evaluate(send, sid, 'Boolean(window.__scene)').catch(() => false))) {
    if (Date.now() - t0 > 20000) throw new Error('index.html never exposed window.__scene (is runtime.js loaded?)');
    await new Promise((r) => setTimeout(r, 100));
  }
  const meta = await evaluate(send, sid, 'window.__scene.ready.then(() => ({ d: __scene.durationSeconds, fps: __scene.fps, w: __scene.width, h: __scene.height }))');

  const checkAt = scene.checkAt && scene.checkAt.length ? scene.checkAt : [meta.d * 1000 - 1];

  if (o.measure) {
    // For each slot, repeat its current text and find the longest prefix that still passes the check
    // at every checkAt time, with all other slots at their current values.
    // Every element sharing the slot name gets the test text (a slot may appear in several places).
    const fn = `async (slot, n, times) => {
      const els = [...document.querySelectorAll('[data-slot="' + slot + '"]')];
      for (const el of els) if (el.dataset.orig == null) el.dataset.orig = el.textContent;
      const orig = els[0].dataset.orig || 'x';
      const base = (orig + ' ').repeat(Math.ceil(n / (orig.length + 1)) + 1);
      const text = base.slice(0, n).trimEnd() || base.slice(0, n);
      for (const el of els) el.textContent = text;
      let bad = false;
      for (const t of times) { await __scene.seek(t); if (__scene.check().length) { bad = true; break; } }
      for (const el of els) el.textContent = el.dataset.orig;
      return !bad;
    }`;
    const all = scene.slots ? Object.keys(scene.slots) : await evaluate(send, sid, '[...new Set([...document.querySelectorAll("[data-slot]")].map(e => e.dataset.slot))]');
    const unknown = (o.slots || []).filter((s) => !all.includes(s));
    if (unknown.length) throw new Error(`unknown slot(s) for --slots: ${unknown.join(', ')}. Slots: ${all.join(', ')}`);
    const slots = o.slots || all;
    const max = o.max ?? 400;
    console.log('slot                 fits   (repeating the current text; use about 90% of this as the limit)');
    const formats = scene.formats || {};
    const fits = (slot, n) => evaluate(send, sid, `(${fn})(${JSON.stringify(slot)}, ${n}, ${JSON.stringify(checkAt)})`);
    for (const slot of slots) {
      if (formats[slot]) { console.log(`${slot.padEnd(20)} fixed format ${formats[slot]}`); continue; }
      // Grow the upper bound (60, 120, 240 ... up to --max) only while it still fits, then binary search.
      let lo = 0, hi = Math.min(60, max);
      while (hi < max && await fits(slot, hi)) { lo = hi; hi = Math.min(hi * 2, max); }
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (await fits(slot, mid)) lo = mid; else hi = mid - 1;
      }
      console.log(`${slot.padEnd(20)} ${String(lo).padStart(4)}${lo === max ? '+' : ''}`);
    }
  }
  if (!o.measure && (o.check || !o.noCheck)) {
    const problems = [];
    for (const ms of checkAt) {
      await evaluate(send, sid, `__scene.seek(${ms})`);
      for (const p of await evaluate(send, sid, '__scene.check()')) problems.push({ at: `${ms} ms`, ...p });
    }
    if (problems.length) {
      console.error('Text fit check failed:');
      for (const p of problems) console.error(`  ${p.at}  ${p.slot}: ${p.issue}${p.need ? ` (needs ${p.need}px, has ${p.have}px)` : ''}`);
      console.error('Shorten the listed slots and run create.mjs again.');
      process.exitCode = 1;
      throw null;
    }
    console.log(`Text fit check passed at ${checkAt.join(', ')} ms.`);
  }

  if (o.frames) {
    for (const ms of o.frames) {
      await evaluate(send, sid, `__scene.seek(${ms})`);
      const { data } = await send('Page.captureScreenshot', { format: 'png' }, sid);
      const file = `${dir}-${String(ms).padStart(5, '0')}ms.png`;
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
      console.log(`Wrote ${file}`);
    }
  }

  if (o.output) {
    const ffmpeg = findFfmpeg();
    const fps = o.fps || meta.fps;
    const total = Math.round(meta.d * fps);
    const from = Math.min(o.from ?? 0, total), to = Math.min(o.to ?? total, total);
    if (to <= from) throw new Error(`--from ${from} --to ${to} selects no frames (the scene has ${total}).`);
    ff = spawn(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', String(o.crf ?? 18), '-preset', 'medium', '-movflags', '+faststart', o.output],
    { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((r, j) => ff.on('exit', (c) => (c === 0 ? r() : j(new Error(`FFmpeg exited with ${c}`)))));
    ff.stdin.on('error', () => {});
    for (let i = from; i < to; i++) {
      await evaluate(send, sid, `__scene.seek(${(i * 1000) / fps})`);
      const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 95 }, sid);
      if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
      if (i % fps === 0) process.stdout.write(`\rRendering ${i}/${total} frames`);
    }
    ff.stdin.end();
    await done;
    ff = null;
    const range = from === 0 && to === total ? '' : ` (frames ${from}-${to - 1} of ${total})`;
    console.log(`\rRendered ${to - from} frames${range} at ${fps} fps, ${meta.w * scale}x${meta.h * scale}: ${o.output}`);
  }
} catch (e) {
  if (e) { console.error(`error: ${e.message}`); process.exitCode = 1; }
} finally {
  if (ff) { try { ff.stdin.destroy(); } catch {} ff.kill('SIGKILL'); }
  await browser.close();
  // Last resort: nothing below needs the event loop, so a stray handle must not keep the command hanging.
  setTimeout(() => process.exit(process.exitCode ?? 0), 500).unref();
}
