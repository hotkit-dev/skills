#!/usr/bin/env node
// Turn a scene folder made by create.mjs into a HyperFrames project (same animation, same text and theme).
// The project renders with the HyperFrames CLI instead of render.mjs. Zero npm dependencies here;
// the HyperFrames CLI itself is fetched by npx when you run it.
// Usage: node scripts/hyperframes.mjs <scene-dir> --out <project-dir> [--force]
// Then:  cd <project-dir> && npx hyperframes check && npx hyperframes render --output out.mp4
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HF_VERSION = '0.9.26';
const here = path.dirname(fileURLToPath(import.meta.url));
const refs = path.join(here, '..', 'references');

function fail(msg) { console.error(`error: ${msg}`); process.exit(1); }

const argv = process.argv.slice(2);
if (!argv.length || argv[0] === '--help' || argv[0] === '-h') {
  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 6).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(0);
}
const src = path.resolve(argv[0]);
let out = null, force = false;
for (let i = 1; i < argv.length; i++) {
  if (argv[i] === '--out') out = argv[++i];
  else if (argv[i] === '--force') force = true;
  else fail(`Unknown option ${argv[i]}`);
}
if (!out) fail('Pass --out <project-dir>.');
out = path.resolve(out);
if (!fs.existsSync(path.join(src, 'index.html'))) fail(`${src} has no index.html. Run scripts/create.mjs first.`);
if (out === src) fail('--out must be a different folder from the scene folder.');
if (fs.existsSync(out) && fs.readdirSync(out).length && !force) fail(`${out} already exists. Pick another --out or add --force.`);

const defaults = JSON.parse(fs.readFileSync(path.join(refs, 'defaults.json'), 'utf8'));
const scene = fs.existsSync(path.join(src, 'scene.json')) ? JSON.parse(fs.readFileSync(path.join(src, 'scene.json'), 'utf8')) : defaults;
const w = scene.width || defaults.width, h = scene.height || defaults.height, d = scene.durationSeconds || defaults.durationSeconds;

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(src, out, { recursive: true, filter: (p) => !/\.(mp4|png)$/i.test(p) });
fs.rmSync(path.join(out, 'runtime.js'), { force: true });
fs.copyFileSync(path.join(refs, 'hyperframes', 'hf-runtime.js'), path.join(out, 'hf-runtime.js'));

let html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
if (!html.includes('<script src="runtime.js"></script>')) fail('index.html does not load runtime.js; it was not made by create.mjs.');
html = html
  .replace(/<meta name="viewport"[^>]*>/, `<meta name="viewport" content="width=${w}, height=${h}">`)
  .replace('</style>\n</head>', `#root { position: relative; width: 100%; height: 100%; overflow: hidden; }\n</style>\n</head>`)
  .replace(/<body>\n?/, `<body>\n<div id="root" data-composition-id="main" data-no-timeline data-start="0" data-width="${w}" data-height="${h}" data-duration="${d}">\n`)
  .replace('<script src="runtime.js"></script>', '</div>\n<script src="hf-runtime.js"></script>');
if (!html.includes('data-composition-id="main"') || !html.includes('#root {')) fail('Could not wrap the scene; index.html layout is unexpected.');
fs.writeFileSync(path.join(out, 'index.html'), html);

const name = path.basename(out).toLowerCase().replace(/[^a-z0-9-]+/g, '-') || 'scene';
fs.writeFileSync(path.join(out, 'package.json'), JSON.stringify({
  name, private: true, type: 'module',
  scripts: {
    check: `npx --yes hyperframes@${HF_VERSION} check`,
    preview: `npx --yes hyperframes@${HF_VERSION} preview`,
    render: `npx --yes hyperframes@${HF_VERSION} render --output ${name}.mp4`,
  },
}, null, 2) + '\n');
fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify({ id: name, name }, null, 2) + '\n');

console.log(`Created HyperFrames project ${out} (${d}s, ${w}x${h}).`);
console.log(`Check:  cd "${out}" && npx --yes hyperframes@${HF_VERSION} check`);
console.log(`Render: cd "${out}" && npx --yes hyperframes@${HF_VERSION} render --output ${name}.mp4`);
