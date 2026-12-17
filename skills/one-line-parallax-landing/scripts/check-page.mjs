#!/usr/bin/env node
// check-page.mjs - open a landing page in headless Chrome and measure it.
// Zero npm dependencies: Node 22+ (built-in WebSocket) and Chrome / Chromium / Edge.
//
// node scripts/check-page.mjs <page.html>                       checks at 1440 and 390 px
// node scripts/check-page.mjs <page.html> --shots <dir>         + viewport and full-page screenshots
// node scripts/check-page.mjs <page.html> --video <out.mp4>     + a 12 s scroll-through recording (needs FFmpeg)
// Options: --widths 1440,390  --seconds 12  --video-only (skip the checks)  --chrome <path>  --ffmpeg <path>  --theme <name>
//
// What it checks (each failure is printed with the element and the fix):
//   no horizontal scroll; no visible text outside the viewport; no clipped text; no two text blocks overlapping;
//   no text under the contract minimum (11 px); every image loaded; no request leaves the page folder;
//   every interaction in window.__pageStates triggers and resets; with prefers-reduced-motion every
//   reveal is already visible and nothing is moved by parallax.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const o = { widths: '1440,390', seconds: 12 };
const files = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) o[a.slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  else files.push(a);
}
function fail(msg) { console.error(`error: ${msg}`); process.exit(2); }
if (!files[0]) fail('usage: node scripts/check-page.mjs <page.html> [--shots dir] [--video out.mp4]');
const page = path.resolve(files[0]);
if (!fs.existsSync(page)) fail(`${page} does not exist.`);
if (typeof WebSocket === 'undefined') fail('Node.js 22 or newer is required (built-in WebSocket).');
const MIN_FONT = 11;
const pageDir = path.dirname(page);

function findChrome() {
  const c = [o.chrome, process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter((p) => typeof p === 'string');
  for (const p of c) if (fs.existsSync(p)) return p;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']) {
    const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [name], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim()) return r.stdout.trim().split('\n')[0];
  }
  fail('Chrome, Chromium or Edge not found. Install one or pass --chrome <path>.');
}

async function launch() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'page-check-'));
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
  const listeners = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    } else if (msg.method) for (const l of listeners) l(msg);
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params, sessionId }));
  });
  const exited = new Promise((r) => proc.once('exit', r));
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
  return { send, close, on: (fn) => listeners.push(fn) };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function evaluate(send, sid, expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, sid);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}

// Runs inside the page. Returns a list of problems at the current scroll position.
const MEASURE = `(() => {
  const MIN = ${MIN_FONT};
  const vw = document.documentElement.clientWidth;
  const out = [];
  const name = (el) => {
    let s = el.tagName.toLowerCase();
    if (el.id) s += '#' + el.id;
    else if (el.classList.length) s += '.' + [...el.classList].slice(0, 2).join('.');
    const t = (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 32);
    return t ? s + ' "' + t + '"' : s;
  };
  const visible = (el) => {
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
    }
    return true;
  };
  if (document.documentElement.scrollWidth > vw + 1) out.push(['overflow-x', 'page is ' + document.documentElement.scrollWidth + ' px wide at a ' + vw + ' px viewport', 'find the element wider than the screen; use max-width:100% or a smaller clamp() size']);
  const texts = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  while (walker.nextNode()) {
    const n = walker.currentNode;
    if (!n.textContent.trim()) continue;
    const el = n.parentElement;
    if (!el || seen.has(el) || el.closest('[data-check-skip],script,style,noscript')) continue;
    seen.add(el);
    if (!visible(el)) continue;
    const r = document.createRange(); r.selectNodeContents(el);
    const rects = [...r.getClientRects()].filter((b) => b.width > 0 && b.height > 0);
    if (!rects.length) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < MIN - 0.01) out.push(['font-size', name(el) + ' is ' + fs + ' px (minimum ' + MIN + ' px)', 'raise it to the contract size']);
    for (const b of rects) if (b.right > vw + 1 || b.left < -1) { out.push(['offscreen', name(el) + ' runs past the viewport edge (' + Math.round(b.left) + '..' + Math.round(b.right) + ' px)', 'shorten the copy or let it wrap']); break; }
    let fixed = false;
    for (let n = el; n && n !== document.body; n = n.parentElement) if (getComputedStyle(n).position === 'fixed') { fixed = true; break; }
    texts.push({ el, rects, fixed });
  }
  document.querySelectorAll('h1,h2,h3,h4,p,a,button,label,span,li,dt,dd,figcaption,input').forEach((el) => {
    if (!visible(el)) return;
    const cs = getComputedStyle(el);
    const clips = cs.overflow === 'hidden' || cs.overflowX === 'hidden' || cs.textOverflow === 'ellipsis';
    if (clips && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) out.push(['clipped', name(el) + ' is cut off (' + el.scrollWidth + ' > ' + el.clientWidth + ' px)', 'shorten the copy or let the box grow']);
  });
  const vh = innerHeight;
  const onScreen = texts.filter((t) => t.rects.some((b) => b.bottom > 0 && b.top < vh));
  for (let i = 0; i < onScreen.length; i++) for (let j = i + 1; j < onScreen.length; j++) {
    const A = onScreen[i], B = onScreen[j];
    if (A.el.contains(B.el) || B.el.contains(A.el)) continue;
    if (A.fixed || B.fixed || A.el.closest('[data-overlap-ok]') || B.el.closest('[data-overlap-ok]')) continue;
    let hit = 0;
    for (const a of A.rects) for (const b of B.rects) {
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 2 && h > 2) hit = Math.max(hit, w * h);
    }
    if (hit > 6) out.push(['overlap', name(A.el) + ' overlaps ' + name(B.el), 'move one of them or add spacing']);
  }
  return out;
})()`;

const browser = await launch();
const { send } = browser;
const external = new Set();
browser.on((msg) => {
  if (msg.method === 'Network.requestWillBeSent') {
    const u = msg.params.request.url;
    if (!/^(file|data|blob|about):/.test(u)) external.add(u);
  }
});
let failures = 0;
const report = (ok, label, detail = '', fix = '') => {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' - ' + detail : ''}${!ok && fix ? '\n      fix: ' + fix : ''}`);
};
let ff = null;
try {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId: sid } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, sid);
  await send('Network.enable', {}, sid);
  const url = pathToFileURL(page).href + (o.theme ? `?theme=${encodeURIComponent(o.theme)}` : '');

  const load = async (width, reduced = false) => {
    const phone = width < 600;
    await send('Emulation.setDeviceMetricsOverride', { width, height: phone ? 844 : 900, deviceScaleFactor: phone ? 2 : 1, mobile: phone }, sid);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] }, sid);
    await send('Page.navigate', { url }, sid);
    for (let t = 0; t < 100; t++) {
      if (await evaluate(send, sid, `document.readyState === 'complete'`)) break;
      await sleep(100);
    }
    await evaluate(send, sid, `document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }))))`);
    await sleep(300);
  };
  const scrollTo = async (y) => { await evaluate(send, sid, `window.scrollTo(0, ${y}); new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))`); };
  const shot = async (file, full = false) => {
    const params = { format: 'jpeg', quality: 82 };
    if (full) {
      const h = await evaluate(send, sid, `document.documentElement.scrollHeight`);
      const w = await evaluate(send, sid, `document.documentElement.clientWidth`);
      params.captureBeyondViewport = true;
      params.clip = { x: 0, y: 0, width: w, height: h, scale: 1 };
    }
    const { data } = await send('Page.captureScreenshot', params, sid);
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
  };

  const widths = o['video-only'] ? [] : String(o.widths).split(',').map(Number).filter(Boolean);
  for (const width of widths) {
    console.log(`\n== ${width} px`);
    await load(width);
    const height = await evaluate(send, sid, `document.documentElement.scrollHeight`);
    const vh = await evaluate(send, sid, `innerHeight`);
    const problems = new Map();
    for (let y = 0; y < height; y += Math.round(vh * 0.6)) {
      await scrollTo(y);
      await sleep(900); // longest reveal is 800 ms
      for (const p of await evaluate(send, sid, MEASURE)) problems.set(p[0] + p[1], p);
    }
    const byKind = {};
    for (const p of problems.values()) (byKind[p[0]] ||= []).push(p);
    for (const kind of ['overflow-x', 'offscreen', 'clipped', 'overlap', 'font-size']) {
      const list = byKind[kind] || [];
      report(!list.length, `${kind}`, list.length ? `${list.length} found` : 'none');
      for (const p of list.slice(0, 8)) console.log(`      ${p[1]}\n      fix: ${p[2]}`);
    }
    const broken = await evaluate(send, sid, `[...document.images].filter((i) => !i.naturalWidth).map((i) => i.getAttribute('src'))`);
    report(!broken.length, 'images load', broken.length ? broken.join(', ') : `${await evaluate(send, sid, 'document.images.length')} images`);
    const unrevealed = await evaluate(send, sid, `[...document.querySelectorAll('[data-reveal]')].filter((e) => !e.classList.contains('is-in')).length`);
    report(!unrevealed, 'every reveal fires while scrolling', unrevealed ? `${unrevealed} never revealed` : '');

    const states = await evaluate(send, sid, `(window.__pageStates || []).map((s) => s.name)`);
    for (let i = 0; i < states.length; i++) {
      await scrollTo(0);
      const res = await evaluate(send, sid, `(async () => {
        const s = window.__pageStates[${i}];
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        await s.trigger(); await wait(700);
        const on = !!s.isOn();
        await s.reset(); await wait(700);
        const off = !s.isOn();
        return { on, off };
      })()`);
      report(res.on && res.off, `state "${states[i]}"`, `${res.on ? 'triggers' : 'does not trigger'}, ${res.off ? 'resets' : 'does not reset'}`, 'see window.__pageStates in the page script');
    }
    if (o.shots) {
      fs.mkdirSync(o.shots, { recursive: true });
      await scrollTo(0); await sleep(500);
      await shot(path.join(o.shots, `${width}-top.jpg`));
      await shot(path.join(o.shots, `${width}-full.jpg`), true);
      console.log(`      screenshots: ${o.shots}/${width}-top.jpg, ${width}-full.jpg`);
    }
  }

  if (!o['video-only']) {
  console.log('\n== prefers-reduced-motion: reduce');
  await load(widths[0] || 1440, true);
  const rm = await evaluate(send, sid, `(() => {
    const hidden = [...document.querySelectorAll('[data-reveal]')].filter((e) => parseFloat(getComputedStyle(e).opacity) < 0.99).length;
    window.scrollTo(0, 600);
    return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => {
      const moved = [...document.querySelectorAll('[data-parallax]')].filter((e) => { const t = getComputedStyle(e).transform; return t && t !== 'none' && t !== 'matrix(1, 0, 0, 1, 0, 0)'; }).length;
      r({ hidden, moved });
    })));
  })()`);
  report(!rm.hidden, 'reveals are instant', rm.hidden ? `${rm.hidden} still hidden` : '', 'reveal CSS must be inside @media (prefers-reduced-motion: no-preference)');
  report(!rm.moved, 'parallax is off', rm.moved ? `${rm.moved} layers still move` : '', 'skip the parallax loop when reduced motion is on');

  report(!external.size, 'no request leaves the page folder', external.size ? [...external].slice(0, 5).join(', ') : '', 'bundle fonts, images and scripts next to the page');
  }

  if (o.video) {
    const ffmpeg = o.ffmpeg || process.env.FFMPEG_PATH || 'ffmpeg';
    if (spawnSync(ffmpeg, ['-version']).status !== 0) fail('FFmpeg not found. Install it or pass --ffmpeg <path>.');
    await load(1440);
    const fps = 24, frames = Math.round(Number(o.seconds) * fps);
    const max = await evaluate(send, sid, `document.documentElement.scrollHeight - innerHeight`);
    ff = spawn(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-',
      '-vf', 'scale=1440:-2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-movflags', '+faststart', path.resolve(o.video)], { stdio: ['pipe', 'ignore', 'inherit'] });
    const hold = Math.round(fps * 1.2);
    for (let f = 0; f < frames; f++) {
      const t = Math.min(1, Math.max(0, (f - hold) / (frames - hold * 2)));
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      await scrollTo(Math.round(e * max));
      const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80, optimizeForSpeed: true }, sid);
      if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
    }
    ff.stdin.end();
    await new Promise((r) => ff.once('exit', r));
    ff = null;
    console.log(`\nvideo: ${o.video} (${frames} frames, ${o.seconds} s)`);
  }
} finally {
  if (ff) try { ff.kill('SIGKILL'); } catch {}
  await browser.close();
}
console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.');
process.exitCode = failures ? 1 : 0;
setTimeout(() => process.exit(process.exitCode), 500).unref();
