// Renders the site images from the real Levi window page, with invented meetings.
// Usage: node tools/shots.mjs [en,pt,es,fr,it] [hero,start,slides,search,styles,og]
// For the dark pages each one, except og, also comes as <name>-dark: dark windows, or the styles on a light background.
//
// The page comes from a git tag of the app repo, read without touching its
// checkout; meetings, slides and store titles come from levi-marketing/capturas.
// Output: assets/shots/<language>/*.webp and og.jpg. Needs Google Chrome and cwebp.
import http from 'node:http';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const LABS = process.env.LABS || join(homedir(), 'Developer/LABS');
const TAG = process.env.LEVI_TAG || 'mac-2.0.0-28';
const CAPTURAS = pathToFileURL(join(LABS, 'levi-marketing/capturas') + '/');
const { AGORA: NOW, REUNIAO: MEETING } = await import(new URL('reunioes.mjs', CAPTURAS));
const { slideHTML } = await import(new URL('slides.mjs', CAPTURAS));
const ROOT = new URL('../', import.meta.url);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ID = 'AAAAAAAA-0000-4000-8000-000000000001';
const LOCALES = { en: 'en', pt: 'pt-BR', es: 'es', fr: 'fr', it: 'it' };
// Window in points and its title bar, as measured on the real app (macOS 26).
const WIN = { w: 1060, h: 720, bar: 32 };

const page = Object.fromEntries(['index.html', 'app.js', 'i18n.js', 'style.css'].map((f) =>
  [f, execFileSync('git', ['-C', join(LABS, 'levi'), 'show', `${TAG}:meeting-window/page/${f}`])]));
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css' };

const SHOTS = {
  hero: {},
  start: { list: true, recording: true },
  slides: { prepare: `document.querySelector('#modes [data-m=slides]').click(); setTimeout(() => { const rs = document.querySelector('#rs'), [before, target] = document.querySelectorAll('#body .sr'); before.style.visibility = 'hidden'; rs.scrollTop += target.getBoundingClientRect().top - rs.getBoundingClientRect().top - 62; }, 150)` },
  search: { list: true, search: true },
};
// The same four windows for the dark version of the site.
for (const name of Object.keys(SHOTS)) SHOTS[name + '-dark'] = { ...SHOTS[name], theme: 'dark' };
const MOSAIC = [['retro', 'dark'], ['ink', 'dark'], ['vapor', 'light'], ['terminal', 'dark'], ['terminal', 'dark'], ['vapor', 'dark'], ['retro', 'light'], ['ink', 'light'], ['brutal', 'light'], ['ink', 'light'], ['retro', 'dark'], ['vapor', 'light'], ['brutal', 'light'], ['ink', 'dark'], ['terminal', 'dark'], ['retro', 'light']];

/* ---------- what the app would answer to the page ---------- */
const clock = (s) => [s / 60, s % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':');
function host(lang, look = 'ink', theme = 'light', { list, recording } = {}) {
  const d = MEETING[lang], voices = Object.fromEntries(MEETING.pessoas.map((p, i) => ['S' + (i + 1), p]));
  const item = { id: ID, file: true, startedAt: MEETING.inicio, durationMs: MEETING.duracao * 1000, title: d.titulo, audio: true, slides: MEETING.slides.length, thumbs: ['1.jpg', '2.jpg', '3.jpg'], transcript: { state: 'done', revision: 1, version: '1', speakers: Object.keys(voices) }, people: { revision: 1, voices } };
  const others = MEETING.outras.map(([startedAt, minutes, people], i) => ({ ...item, id: ID.slice(0, -1) + (i + 2), startedAt, durationMs: minutes * 6e4, title: d.outras[i][0], slides: 0, thumbs: undefined, transcript: { ...item.transcript, speakers: people.map((_, k) => 'S' + (k + 1)) }, people: { revision: 1, voices: Object.fromEntries(people.map((p, k) => ['S' + (k + 1), p])) } }));
  const now = Date.parse(NOW);
  const events = [
    { event: 'host', platform: 'mac', version: '2.0.0', language: LOCALES[lang], theme, commands: ['rename', 'names', 'delete', 'reveal', 'chooseFolder', 'help', 'quit', 'slidesWindow', 'slidesPause'] },
    { event: 'settings', items: [{ key: 'automatic', value: true }, { key: 'microphone', value: true }, { key: 'slides', value: true }, { key: 'denoise', value: true }, { key: 'calendar', value: true }, { key: 'transcribe', value: true }, { key: 'language', value: 'auto', options: ['auto', 'pt', 'en', 'es', 'fr', 'it', 'ru', 'uk'] }, { key: 'folder', value: 'Levi' }, { key: 'look', value: look, options: ['ink', 'brutal', 'terminal', 'vapor', 'retro'] }] },
    recording ? { event: 'recording', active: true, startedAtMs: now - 754000, slides: 'active' } : { event: 'recording', active: false },
    { event: 'meetings', folder: true, items: [item, ...others] }, ...(list ? [] : [{ event: 'show', id: ID }]),
  ];
  return `{ const Real = Date, shift = ${now} - Real.now(); window.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(Real.now() + shift); } static now() { return Real.now() + shift; } }; } window.ipc = { postMessage(text) { const c = JSON.parse(text), say = (e) => setTimeout(() => window.levi.receive(e)); if (c.cmd === 'ready') ${JSON.stringify(events)}.forEach(say); if (c.cmd === 'open') say({ event: 'files', id: c.id, audio: 'ready', slides: 'ready' }); say({ event: 'reply', n: c.n, ok: true }); } };`;
}

/* ---------- server of the real page ---------- */
let current = 'en'; const slides = {};
const server = http.createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname, d = MEETING[current], base = `/meetings/${ID}/`;
  const send = (type, body) => { res.writeHead(200, { 'Content-Type': type }); res.end(body); };
  if (path === base + 'transcript') return send('text/plain; charset=utf-8', d.falas.map(([p, s, t]) => `[S${p + 1}] ${clock(s)}\n${t}`).join('\n\n') + '\n');
  if (path === base + 'slides') return send('application/json', JSON.stringify({ version: 1, slides: MEETING.slides.map((s, n) => ({ image: `${n}.jpg`, offset_ms: s[0] * 1000 })) }));
  const other = /^\/meetings\/.*(\d)\/transcript$/.exec(path);
  if (other) return send('text/plain; charset=utf-8', d.outras[other[1] - 2].slice(1).map((t, k) => `[S${k + 1}] ${clock(95 + k * 40)}\n${t}`).join('\n\n') + '\n');
  if (path.startsWith(base + 'slides/')) return send('image/jpeg', slides[current][parseInt(path.split('/').pop())]);
  const file = path === '/' ? 'index.html' : path.slice(1);
  if (page[file]) return send(TYPES[file.split('.').pop()] + '; charset=utf-8', page[file]);
  res.writeHead(404).end();
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));

/* ---------- Chrome ---------- */
const profile = await mkdtemp(join(tmpdir(), 'levi-site-shots-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--hide-scrollbars', '--force-color-profile=srgb', '--no-first-run', 'about:blank']);
const endpoint = await new Promise((ok) => { let s = ''; chrome.stderr.on('data', (p) => { s += p; const m = /ws:\/\/\S+/.exec(s); if (m) ok(m[0]); }); });
const ws = new WebSocket(endpoint); await new Promise((ok) => { ws.onopen = ok; });
let count = 0; const pending = new Map();
ws.onmessage = ({ data }) => { const r = JSON.parse(data), p = pending.get(r.id); if (p) { pending.delete(r.id); r.error ? p[1](new Error(r.error.message)) : p[0](r.result); } };
const cdp = (method, params = {}, sessionId) => new Promise((...p) => { pending.set(++count, p); ws.send(JSON.stringify({ id: count, method, params, sessionId })); });
const ready = (condition) => `new Promise((ok, fail) => { const t0 = Date.now(), look = () => (${condition}) ? document.fonts.ready.then(() => setTimeout(ok, 250)) : Date.now() - t0 > 8000 ? fail(new Error('the screen never got ready')) : setTimeout(look, 50); look(); })`;
async function tab(width, height, deviceScaleFactor) {
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' }), { sessionId } = await cdp('Target.attachToTarget', { targetId, flatten: true });
  const run = (m, p) => cdp(m, p, sessionId);
  await run('Page.enable'); await run('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });
  const evaluate = async (expression) => { const r = await run('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  return { run, evaluate, photo: async (options = { format: 'png' }) => (await run('Page.captureScreenshot', options)).data,
    show: async (html) => { const { frameTree } = await run('Page.getFrameTree'); await run('Page.setDocumentContent', { frameId: frameTree.frame.id, html }); await evaluate(ready('[...document.images].every((i) => i.complete)')); }, close: () => cdp('Target.closeTarget', { targetId }) };
}

// Photographs the real page and returns the image and its paper color, which continues in the title bar.
async function photograph(lang, { prepare, look, theme, scale, search, ...rest }) {
  const t = await tab(WIN.w, WIN.h, scale);
  await t.run('Page.addScriptToEvaluateOnNewDocument', { source: host(lang, look, theme, rest) });
  await t.run('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` });
  await t.evaluate(ready(`((p) => p.length && p.every((i) => i.complete && i.naturalWidth))([...document.querySelectorAll('${rest.list ? '#ledger' : '#body'} img')])`));
  if (search) prepare = `document.querySelector('#bsearch').click(); document.querySelector('#q').value = ${JSON.stringify(MEETING[lang].busca)}; document.querySelector('#q').dispatchEvent(new Event('input', { bubbles: true })); await new Promise((ok) => setTimeout(ok, 700))`;
  if (prepare) await t.evaluate(`(async () => { ${prepare}; document.activeElement?.blur(); await new Promise((ok) => setTimeout(ok, 500)); })()`);
  const paper = await t.evaluate(`((bar) => bar === 'rgba(0, 0, 0, 0)' ? getComputedStyle(document.body).backgroundColor : bar)(getComputedStyle(document.querySelector('.bar')).backgroundColor)`);
  const image = await t.photo(); await t.close();
  return [image, paper];
}

/* ---------- composition ---------- */
const font = (await readFile(new URL('assets/fonts/InterTight.woff2', ROOT))).toString('base64');
const frame = (image, paper, zoom, extra = '') => `<div class="w" style="width:${WIN.w * zoom}px;background:${paper};--z:${zoom}px;${extra}"><div class="b"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i></div><img src="data:image/png;base64,${image}"></div>`;
const NIGHT = '#191815', PAPER = '#f3f0ea'; // --stage in styles.css, light and dark
const SHADOW = { [NIGHT]: 'box-shadow:0 0 0 1px rgb(0 0 0/.5),0 30px 80px rgb(0 0 0/.45)', [PAPER]: 'box-shadow:0 0 0 1px rgb(0 0 0/.1),0 6px 14px rgb(0 0 0/.12)' };
const sheet = (body, round, ground = NIGHT) => `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Title;font-weight:100 900;src:url(data:font/woff2;base64,${font})}
*{margin:0;box-sizing:border-box}body{height:100vh;overflow:hidden;background:${ground};color:#fff}
h1{position:absolute;left:0;right:0;top:44px;text-align:center;font:600 52px/1.1 Title;letter-spacing:-.018em;white-space:nowrap}
.w{position:absolute;overflow:hidden;${round ? 'border-radius:calc(var(--z)*16);' + SHADOW[ground] : ''}}
.b{display:flex;gap:calc(var(--z)*9);align-items:center;height:calc(var(--z)*${WIN.bar});padding-left:calc(var(--z)*9)}
.b i{width:calc(var(--z)*14);height:calc(var(--z)*14);border-radius:50%;box-shadow:inset 0 0 0 .5px rgb(0 0 0/.18)}
img{display:block;width:100%}</style>${body}`;
async function compose(html, width, height, scale, options) {
  const t = await tab(width, height, scale); await t.show(html);
  const image = Buffer.from(await t.photo(options), 'base64'); await t.close(); return image;
}
async function webp(png, file) {
  const raw = join(profile, 'raw.png'); await writeFile(raw, png);
  execFileSync('cwebp', ['-quiet', '-q', '82', '-m', '6', '-sharp_yuv', raw, '-o', file]);
}

try {
  for (const lang of (process.argv[2] || Object.keys(LOCALES).join()).split(',')) {
    current = lang; const out = new URL(`assets/shots/${lang}/`, ROOT); await mkdir(out, { recursive: true });
    const deck = await tab(1600, 1000, 1); slides[lang] = [];
    for (const [n, [, kind]] of MEETING.slides.entries()) { await deck.show(slideHTML(lang, kind, n + 1)); slides[lang].push(Buffer.from(await deck.photo({ format: 'jpeg', quality: 90 }), 'base64')); }
    await deck.close();
    for (const name of (process.argv[3] || [...Object.keys(SHOTS), 'styles', 'styles-dark', 'og'].join()).split(',')) {
      const file = new URL(name === 'og' ? 'og.jpg' : `${name}.webp`, out).pathname;
      if (name.startsWith('styles')) {
        const z = 0.5, w = WIN.w * z + 26, h = (WIN.h + WIN.bar) * z + 26, seen = {};
        for (const [look, theme] of MOSAIC) seen[look + theme] ??= await photograph(lang, { look, theme, scale: 1.5 * z });
        const body = '<div style="position:absolute;left:-340px;top:-470px;transform:rotate(-8deg)">' + MOSAIC.map(([look, theme], k) => frame(...seen[look + theme], z, `left:${(k % 4) * w - (Math.floor(k / 4) % 2) * 190 + 60}px;top:${Math.floor(k / 4) * h}px`)).join('') + '</div>';
        await webp(await compose(sheet(body, true, name === 'styles-dark' ? PAPER : NIGHT), 1600, 800, 1.5), file);
      } else if (name === 'og') {
        const title = JSON.parse(await readFile(new URL(`locales/${LOCALES[lang]}.json`, ROOT)))['hero.h1'], z = 1;
        await writeFile(file, await compose(sheet(`<h1>${title}</h1>` + frame(...await photograph(lang, { scale: z }), z, `left:${(1200 - WIN.w * z) / 2}px;top:138px`), true), 1200, 630, 1, { format: 'jpeg', quality: 86 }));
      } else {
        const scale = 2.2; await webp(await compose(sheet(frame(...await photograph(lang, { ...SHOTS[name], scale }), 1), false), WIN.w, WIN.h + WIN.bar, scale), file);
      }
      console.log(file);
    }
  }
} finally {
  const gone = new Promise((ok) => chrome.once('exit', ok)); ws.close(); chrome.kill(); server.closeAllConnections(); server.close(); await gone;
  await rm(profile, { recursive: true, force: true, maxRetries: 5 });
}
