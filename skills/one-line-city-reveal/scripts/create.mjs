#!/usr/bin/env node
// Build an editable copy of this scene with your own text and theme.
// Shared by every single-shot video pack; only references/ differs between packs.
// Usage: node scripts/create.mjs --out ./my-scene [--theme <name> | --accent "#RRGGBB"]
//        [--set slot=value ...] [--data content.json] [--force] [--help]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const refs = path.join(root, 'references');
const defaults = JSON.parse(fs.readFileSync(path.join(refs, 'defaults.json'), 'utf8'));

function parseArgs(argv) {
  const o = { set: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) fail(`${a} needs a value`);
      return argv[++i];
    };
    if (a === '--help' || a === '-h') o.help = true;
    else if (a === '--out') o.out = next();
    else if (a === '--composition') o.composition = next();
    else if (a === '--theme') o.theme = next();
    else if (a === '--accent') o.accent = next();
    else if (a === '--data') o.data = next();
    else if (a === '--force') o.force = true;
    else if (a === '--set') {
      const kv = next();
      const eq = kv.indexOf('=');
      if (eq < 1) fail(`--set expects slot=value, got "${kv}"`);
      o.set[kv.slice(0, eq)] = kv.slice(eq + 1);
    } else fail(`Unknown option ${a}. Run with --help.`);
  }
  return o;
}

function fail(msg) {
  console.error(`error: ${msg}`);
  process.exit(1);
}

function usage() {
  const rows = Object.keys(defaults.slots).map((k) => {
    const note = defaults.notes && defaults.notes[k] ? `  (${defaults.notes[k]})` : '';
    return `  ${k.padEnd(18)} max ${String(defaults.limits[k]).padStart(2)}  default "${defaults.slots[k]}"${note}`;
  });
  console.log(`${defaults.title}: ${defaults.durationSeconds}s, ${defaults.width}x${defaults.height}, ${defaults.fps} fps
Usage: node scripts/create.mjs --out ./my-scene [--theme ${Object.keys(defaults.themes).join('|')} | --accent "#RRGGBB"]
       [--set slot=value ...] [--data content.json] [--force]
Text slots:
${rows.join('\n')}`);
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const visible = (s) => s.replace(/\[\[|\]\]/g, '');

function hexToHsl(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) fail(`--accent must look like "#C6122A", got "${hex}"`);
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return [h, s * 100, l * 100];
}

function themeVars(opts) {
  const name = opts.theme || defaults.defaultTheme;
  if (!defaults.themes[name]) fail(`Unknown theme "${name}". Themes: ${Object.keys(defaults.themes).join(', ')}`);
  const vars = { ...defaults.themes[name] };
  if (opts.accent) {
    const [h, s, l] = hexToHsl(opts.accent);
    for (const [k, dl] of Object.entries(defaults.accentMap || {})) {
      vars[k] = `hsl(${h.toFixed(1)} ${s.toFixed(1)}% ${Math.max(4, Math.min(96, l + dl)).toFixed(1)}%)`;
    }
  }
  return { label: opts.accent || name, css: Object.entries(vars).map(([k, v]) => `${k}: ${v};`).join(' ') };
}

const opts = parseArgs(process.argv.slice(2));
if (opts.composition && !['center','left','right'].includes(opts.composition)) fail('composition must be center, left or right');
if (opts.help) { usage(); process.exit(0); }

const values = { ...defaults.slots };
if (opts.data) Object.assign(values, JSON.parse(fs.readFileSync(opts.data, 'utf8')));
Object.assign(values, opts.set);

const problems = [];
for (const [k, v] of Object.entries(values)) {
  if (!(k in defaults.slots)) { problems.push(`unknown slot "${k}"`); continue; }
  if (typeof v !== 'string') { problems.push(`slot "${k}" must be text`); continue; }
  const len = [...visible(v)].length;
  if (len > defaults.limits[k]) problems.push(`slot "${k}" is ${len} characters; the limit is ${defaults.limits[k]}. Shorten it.`);
  const fmt = defaults.formats && defaults.formats[k];
  if (fmt && !new RegExp(fmt).test(v)) problems.push(`slot "${k}" must match ${fmt}, got "${v}"`);
}
if (problems.length) fail(problems.join('\n       '));

const out = path.resolve(opts.out || 'scene-out');
if (fs.existsSync(out) && fs.readdirSync(out).length && !opts.force) {
  fail(`${out} already exists and is not empty. Pick another --out or add --force to replace it.`);
}
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(refs, 'project'), out, { recursive: true });

const indexPath = path.join(out, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');
// A slot may appear in several places (e.g. a name in the title and in the footer): every copy is filled.
for (const [k, v] of Object.entries(values)) {
  const re = new RegExp(`(<([a-z0-9]+)\\b[^>]*\\bdata-slot="${k}"[^>]*>)([\\s\\S]*?)(</\\2>)`, 'gi');
  const inner = esc(v).replace(/\[\[([\s\S]+?)\]\]/g, '<em class="hl">$1</em>');
  let hits = 0;
  html = html.replace(re, (_m, open, _tag, _old, close) => { hits++; return open + inner + close; });
  if (!hits) fail(`index.html has no element with data-slot="${k}"`);
}
const theme = themeVars(opts);
html = html.replace(/<style id="scene-theme">[\s\S]*?<\/style>/, `<style id="scene-theme">:root { ${theme.css} }</style>`);
html = html.replace('class="ol" data-scene', 'class="ol" data-scene data-composition="' + (opts.composition || 'center') + '"');
fs.writeFileSync(indexPath, html);
fs.writeFileSync(path.join(out, 'scene.json'), JSON.stringify({
  title: defaults.title, durationSeconds: defaults.durationSeconds, fps: defaults.fps,
  width: defaults.width, height: defaults.height, checkAt: defaults.checkAt || [], formats: defaults.formats || {}, theme: theme.label, composition: opts.composition || 'center', slots: values,
}, null, 2));

console.log(`Created ${out} (${defaults.durationSeconds}s, ${defaults.width}x${defaults.height}, theme ${theme.label}).`);
console.log(`Preview: open ${path.join(out, 'index.html')} in a browser`);
console.log(`Check:   node "${path.join(root, 'scripts', 'render.mjs')}" "${out}" --check`);
console.log(`Render:  node "${path.join(root, 'scripts', 'render.mjs')}" "${out}" --output "${out}.mp4"`);
