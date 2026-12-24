// Takes the iPhone screens of the home page from the real Levi page, as live HTML instead of pictures:
// sharp at any size, in the visitor's language, and dressed by the site's style picker like the app itself.
// Usage: npm install --no-save jsdom postcss && node tools/phone.mjs && node build.mjs
//
// The page and the conversation that comes with the iPhone app are read from a git tag of the app repo
// (LEVI, default ~/Developer/LABS/levi; LEVI_IOS_TAG), without touching its checkout. Needs cwebp.
// The meetings on the list and their slides follow assets/shots: run it again after tools/shots.mjs.
// Output: assets/phone/<language>.json, assets/phone/<language>-<n>.webp and phone.css.
//
// Every tag becomes l-<tag>, every class l-<name> and every id l-i-<name>, so neither style sheet reaches the other.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import postcss from 'postcss';

const LEVI = process.env.LEVI || join(homedir(), 'Developer/LABS/levi'), TAG = process.env.LEVI_IOS_TAG || 'ios-2.2.0-7';
const ROOT = fileURLToPath(new URL('../', import.meta.url)), OUT = join(ROOT, 'assets/phone');
const git = (path, encoding = 'utf8') => execFileSync('git', ['-C', LEVI, 'show', `${TAG}:${path}`], { encoding, maxBuffer: 1 << 26 });
const LOCALES = { en: 'en', pt: 'pt-BR', es: 'es', fr: 'fr', it: 'it' };
const SCREEN = { width: 393, height: 852, top: 59, bottom: 34 }; // iPhone 16, in points
const NOW = new Date(2026, 11, 16, 9, 41);
// The other meetings on the list are the ones of the Mac window in the same page (assets/shots), seen the day after:
// days ago, hour, minute, how long, people. The first one brings its slides, cut from that image.
const OTHERS = [[1, 10, 0, 38, ['Marina', 'Leo', 'Anna']], [2, 16, 0, 24, ['Leo', 'Martin']], [2, 9, 30, 41, ['Marina', 'Sofia']], [5, 11, 0, 32, ['Anna', 'Daniel']]];
const TITLES = {
  en: ['Opening the Village store', 'Woodwork', 'Summer menu', 'Interview: front of house'],
  pt: ['Abertura da loja da Vila', 'Marcenaria', 'Cardápio de verão', 'Entrevista: atendimento'],
  es: ['Apertura de la tienda del Centro', 'Carpintería', 'Carta de verano', 'Entrevista: atención'],
  fr: ['Ouverture de la boutique du Centre', 'Menuiserie', 'Carte d’été', 'Entretien : accueil'],
  it: ['Apertura del negozio in Centro', 'Falegnameria', 'Menu estivo', 'Colloquio: accoglienza'],
};
const THUMBS = [1, 2, 3], LEVELS = [.2, .34, .5, .3, .62, .8, .55, .36, .7, .92, .64, .4, .28, .5, .74, .6, .34, .22, .46, .68, .88, .7, .42, .3, .56, .78, .5, .3, .44, .66, .4, .24];

const [html, app, i18n, css] = ['index.html', 'app.js', 'i18n.js', 'style.css'].map((f) => git('meeting-window/page/' + f));
const tick = (ms = 0) => new Promise((ok) => setTimeout(ok, ms));
const clock = (ms) => [ms / 6e4, ms / 1e3 % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':');

/* ---------- the real page, answered as the app answers it ---------- */
async function open(lang, look, theme, screen) {
  const talk = JSON.parse(git(`ios/Example/${lang}/meeting.json`));
  const voices = (names) => Object.fromEntries(names.map((n, i) => ['S' + (i + 1), n]));
  const item = (n, title, at, minutes, origin, names, more) => ({ id: 'm' + n, file: true, title, startedAt: at.toISOString(), durationMs: minutes * 6e4, origin, readOnly: origin !== 'local', audio: true, slides: 0, transcript: { state: 'done', revision: 1, version: '1', speakers: Object.keys(voices(names)) }, people: { revision: 1, voices: voices(names) }, ...more });
  const day = (ago, h, m) => new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - ago, h, m);
  const own = item(0, talk.title, day(0, 9, 10), 1, 'local', talk.people, { durationMs: talk.durationMs });
  const others = OTHERS.map(([ago, h, m, minutes, names], i) => item(i + 1, TITLES[lang][i], day(ago, h, m), minutes, 'mac', names, i ? {} : { slides: 4, thumbs: THUMBS.map((n) => n + '.jpg') }));
  const { window } = new JSDOM(html.replace(/<script.*?<\/script>|<meta http-equiv.*?>|<link.*?>/g, ''), { url: 'https://levi.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const say = (e) => window.levi.receive(e);
  Object.assign(window, {
    fetch: async (url) => ({ ok: true, status: 200, headers: new Map(), text: async () => url.includes('/m0/') && screen === 'read' ? talk.lines.map((l) => `[S${l.speaker}] ${clock(l.at)}\n${l.text}\n`).join('\n') : ['S1', 'S2', 'S3'].slice(0, others[/m(\d)/.exec(url)[1] - 1]?.transcript.speakers.length).map((v) => `[${v}] 00:00\n…\n`).join('\n') }),
    matchMedia: () => ({ matches: false, addEventListener() {} }), CSS: { escape: String }, ResizeObserver: class { observe() {} }, IntersectionObserver: class { observe() {} disconnect() {} },
    ipc: { postMessage(text) { const c = JSON.parse(text); tick().then(() => { if (c.cmd === 'open') say({ event: 'files', id: c.id, audio: 'ready', slides: 'missing' }); say({ event: 'reply', n: c.n, ok: true }); }); } },
  });
  window.Element.prototype.scrollTo = window.HTMLMediaElement.prototype.load = window.HTMLMediaElement.prototype.pause = () => {};
  window.eval(`{ const Real = Date, shift = ${NOW.getTime()} - Real.now(); window.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(Real.now() + shift); } static now() { return Real.now() + shift; } }; }`);
  window.eval(i18n + '\n' + app); await tick();
  const start = (recording) => {
    say({ event: 'host', platform: 'ios', version: '2.2.0', language: LOCALES[lang], theme, commands: ['requestAccess', 'share', 'restore', 'names', 'rename', 'delete', 'retranscribe', 'note', 'audio', 'help'] });
    say({ event: 'settings', items: [{ key: 'purchase', value: true }, { key: 'look', value: look, options: ['ink', 'brutal', 'terminal', 'vapor', 'retro'] }] });
    say({ event: 'recording', ...recording }); say({ event: 'meetings', folder: true, items: screen === 'record' ? others : [own, ...others] });
  };
  if (screen === 'record') { start({ active: true, startedAtMs: NOW.getTime() - 754000, notes: [] }); LEVELS.forEach((value) => say({ event: 'level', value })); }
  else { start({ active: false }); say({ event: 'show', id: 'm0' }); }
  await tick(180);
  if (screen === 'read') {
    // Scrolled to the third line, where the four voices follow one another, with the player still at the start.
    const $ = (selector) => window.document.querySelector(selector), rs = $('#rs'), first = 2, last = 5, at = (n) => talk.lines[n].at / talk.durationMs * 100;
    say({ event: 'audio', id: 'm0', playing: false, time: 0, duration: talk.durationMs / 1000 });
    rs.scrollTop = 600; rs.dispatchEvent(new window.Event('scroll')); await tick(60);
    // jsdom has no layout: what the scroll leaves above goes away, and the frame on the map is set by hand.
    $('#rtop').style.marginBottom = '24px'; $('#rs .page').style.paddingTop = '0'; $('#rs .rhead').hidden = true;
    [...window.document.querySelectorAll('.u')].forEach((e, i) => { if (i < first || i > last) e.hidden = true; });
    $('#map .wn').hidden = false;
    Object.assign($('#map .wn').style, { left: at(first).toFixed(1) + '%', width: (at(last) - at(first)).toFixed(1) + '%' });
  }
  return { window, document: window.document, talk };
}

/* ---------- the screen as markup ---------- */
const DROP = 'script,audio,[hidden],.float,.tip,#zm,#lb,#toast,.dock .gap,#vbtn,#vol,body:has(#index[hidden]) .foot,body:has(#recbar:not([hidden])) .foot';
const VOID = /^(input|img|br)$/;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const names = (value) => value.split(/\s+/).filter(Boolean).map((c) => 'l-' + c);
function write(node, lang) {
  if (node.nodeType === 3) return node.data.trim() ? esc(node.data.replace(/\s+/g, ' ')) : node.data && ' ';
  if (node.nodeType !== 1) return '';
  const tag = node.localName, svg = node.namespaceURI.endsWith('svg'), kids = [...node.childNodes].map((n) => write(n, lang)).join('');
  const cls = [...(node.id ? ['l-i-' + node.id] : []), ...names(node.getAttribute('class') || '')].join(' ');
  const keep = [...node.attributes].filter((a) => svg ? !['class', 'id', 'aria-hidden'].includes(a.name) : ['style', 'aria-selected', 'aria-checked', 'aria-pressed'].includes(a.name)).map((a) => ` ${a.name}="${esc(a.value)}"`).join('');
  if (tag === 'img') return `<img${cls && ` class="${cls}"`} src="/assets/phone/${lang}-${/(\d+)\.jpg/.exec(node.src)[1]}.webp" width="150" height="91" alt="" loading="lazy">`;
  return `<${svg ? tag : 'l-' + tag}${cls && ` class="${cls}"`}${keep}>${VOID.test(tag) ? '' : kids}</${svg ? tag : 'l-' + tag}>`;
}
function markup(document, lang) {
  document.querySelectorAll(DROP).forEach((e) => e.setAttribute('data-gone', ''));
  const body = document.body.cloneNode(true);
  body.querySelectorAll('[data-gone]').forEach((e) => e.remove());
  return write(body, lang).replace(/\s{2,}/g, ' ').replace(/> <(?=\/?l-(div|section|main|header|footer|article|nav))/g, '><');
}

/* ---------- the app's style sheet, only with what these screens use ---------- */
// On the iPhone the app draws everything 15% larger, in whole pixels: the same rule as enlarge() in app.js.
const grow = (text) => text.replace(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)|(\d*\.?\d+)px/g, (all, n) => n === undefined || n < 4 ? all : Math.round(n * 1.15) + 'px');
const split = (list) => { const out = ['']; let depth = 0; for (const c of list) { if (c === '(' || c === '[') depth++; if (c === ')' || c === ']') depth--; if (c === ',' && !depth) out.push(''); else out[out.length - 1] += c; } return out.map((s) => s.trim()); };
function sheet(documents) {
  const used = new Set(), root = postcss.parse(css);
  const width = (params) => { const max = /max-width:\s*(\d+)px/.exec(params), min = /min-width:\s*(\d+)px/.exec(params); return (!max || SCREEN.width <= max[1]) && (!min || SCREEN.width >= min[1]); };
  root.walkComments((c) => c.remove());
  root.walkAtRules((rule) => {
    if (rule.name === 'media' && /width/.test(rule.params) && width(rule.params) && !/prefers|hover/.test(rule.params)) rule.replaceWith(rule.nodes);
    else if (rule.name !== 'supports') rule.remove();
  });
  const seen = (selector) => {
    const plain = selector.replace(/::[\w-]+/g, '').replace(/(^|[\s>+~(,])(?=[)\s>+~,]|$)/g, '$1');
    return documents.some((d) => { try { return [...d.querySelectorAll(plain || '*')].some((e) => !e.closest(DROP)); } catch { return true; } });
  };
  root.walkRules((rule) => {
    const kept = split(rule.selector).filter((s) => !/:(hover|active|focus|disabled)|::(-webkit|selection|placeholder)/.test(s.replace(/:has\([^)]*:focus[^)]*\)/g, ':focus')) && seen(s));
    if (!kept.length) return rule.remove();
    rule.selector = kept.map(rename).join(',');
    rule.walkDecls((d) => {
      if (/^(animation|transition|cursor|touch-action|overscroll-behavior|-webkit)/.test(d.prop)) return d.remove();
      if (/^overflow/.test(d.prop)) d.value = d.value.replace('auto', 'hidden'); // nothing here takes the keyboard
      d.value = grow(d.value).replace(/env\(safe-area-inset-(\w+)(?:,\s*0px)?\)/g, (_, side) => (SCREEN[side] || 0) + 'px').replace(/(\d*\.?\d+)(d?vh|vw)/g, (_, n, unit) => Math.round(n * (unit === 'vw' ? SCREEN.width : SCREEN.height)) / 100 + 'px');
      if (/^font|--font/.test(d.prop)) d.value = d.value.replace(/-apple-system,\s*BlinkMacSystemFont/g, '-apple-system,BlinkMacSystemFont,"Inter Tight"');
    });
  });
  root.walkRules((rule) => { if (!rule.nodes.length) rule.remove(); });
  // Variables nobody reads any more.
  for (let again = true; again;) {
    again = false; const text = root.toString() + documents.map((d) => d.body.innerHTML).join('');
    root.walkDecls(/^--/, (d) => { if (!text.includes(`var(${d.prop}`)) { d.remove(); again = true; } });
  }
  root.walkRules((rule) => { if (!rule.nodes.length) rule.remove(); });
  return root.toString().replace(/\s*\n\s*/g, '').replace(/}/g, '}\n');
}
// What is said of the page's root goes to the site's root (look, mode); the rest lives inside .levi.
// Every selector gains the same weight, one class, so the rules win and lose as they do in the app.
const HTML = /^(?::root|html|\[data-(?:platform|look|theme)[^\]]*\]|:(?:is|not|where)\((?:\s*\[data-(?:look|theme|platform)[^\]]*\]\s*,?)+\))+/;
function rename(selector) {
  const names = (s) => s.replace(/\[[^\]]*\]|(::?[\w-]+)|([.#])([\w-]+)|(^|[\s>+~(,])([a-z][\w-]*)/g, (all, pseudo, kind, name, before, tag) =>
    // An id weighs more than any class: :is() with an id nobody has keeps that weight.
    kind === '.' ? '.l-' + name : kind === '#' ? `:is(.l-i-${name},#_)` : tag ? before + (/^(svg|path|rect|circle|img)$/.test(tag) ? tag : 'l-' + tag) : all);
  const at = HTML.exec(selector)?.[0] || '', rest = selector.slice(at.length);
  const site = at.replace(/html/g, '').replace(/:where\(\s*\[data-platform[^\]]*\]\s*\)|\[data-platform[^\]]*\]/g, '').replace(/data-theme/g, 'data-mode').replace(/data-look="ink"/g, 'data-look=""');
  const inside = `.levi${/\[data-platform/.test(at) && !/:where\(\s*\[data-platform/.test(at) ? '.levi' : ''}`;
  return (site && site !== ':root' ? (/^:(not|is|where)/.test(site) ? ':where(html)' : '') + site + ' ' : '') + inside + (rest && !/^[\s:]/.test(rest) ? ' ' : '') + names(rest);
}
// Browser defaults the app counts on, for tags the browser does not know.
const DEFAULTS = `.levi.levi{position:absolute;inset:0 auto auto 0;width:${SCREEN.width}px;height:${SCREEN.height}px;overflow:hidden;transform:scale(var(--z));transform-origin:0 0;text-align:left;pointer-events:none;user-select:none;-webkit-user-select:none}
.levi :is(l-body,l-main,l-section,l-header,l-footer,l-nav,l-div,l-p,l-h1,l-h2,l-h3,l-article,l-aside,l-form){display:block}
.levi l-body{position:relative;height:100%;overflow:hidden}
.levi l-button{display:inline-block;text-align:center}
.levi :is(svg,img){display:inline;max-width:none}
.levi ::before,.levi ::after{box-sizing:content-box}
.levi l-b{font-weight:700}
.levi l-status{position:absolute;z-index:30;inset:0 0 auto;display:flex;align-items:center;justify-content:space-between;height:${SCREEN.top}px;padding:0 32px 0 52px;font:600 17px/1 -apple-system,BlinkMacSystemFont,"Inter Tight",system-ui,sans-serif;color:var(--color-ink)}
.levi l-status::before{content:"";position:absolute;top:11px;left:50%;width:124px;height:36px;margin-left:-62px;border-radius:18px;background:#000}
.levi l-status svg{width:78px;height:15px;fill:currentColor}
.levi l-body::after{content:"";position:absolute;z-index:30;bottom:8px;left:50%;width:138px;height:5px;margin-left:-69px;border-radius:3px;background:var(--color-ink)}
[data-look="retro"]:not([data-mode="dark"]) .in-hand l-body::after{background:var(--color-paper)}
`;

// The voices around the table take the colors the app gives them in each style. The table is the opposite of the
// page, dark on a light one, so it uses the color of the same person in the other theme.
function voices() {
  const weight = (s) => (s.match(/:root|\[/g) || []).length, rules = [], out = [];
  postcss.parse(css).walkRules((rule) => split(rule.selector).forEach((s) => { if (/^(:root|\[data-(look|theme)="\w+"\])+$/.test(s)) rules.push([s, weight(s), rule]); }));
  rules.sort((a, b) => a[1] - b[1]);
  for (const look of ['', 'brutal', 'terminal', 'vapor', 'retro']) for (const mode of ['light', 'dark']) {
    const theme = mode === 'light' ? 'dark' : 'light', v = {};
    for (const [s, , rule] of rules) {
      const l = /look="(\w+)"/.exec(s)?.[1], th = /theme="(\w+)"/.exec(s)?.[1];
      if ((!l || l === look) && (!th || th === theme)) rule.walkDecls(/^--color-voice-[1-4]$/, (d) => { v[d.prop.slice(-1)] = d.value; });
    }
    const rule = `.room{${Object.entries(v).map(([n, c]) => `--v${n}:${c}`).join(';')}}`;
    if (look && out.some((o) => o === (mode === 'dark' ? ':root[data-mode="dark"] ' : '') + rule)) continue; // same as in Ink
    out.push(`${look || mode === 'dark' ? ':root' : ''}${look && `[data-look="${look}"]`}${mode === 'dark' ? '[data-mode="dark"]' : ''}${look || mode === 'dark' ? ' ' : ''}${rule}`);
  }
  return out.join('\n') + '\n';
}

/* ---------- everything ---------- */
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
const documents = [];
for (const lang of Object.keys(LOCALES)) {
  const screens = {}; let talk;
  for (const screen of ['record', 'read']) {
    const page = await open(lang, 'ink', 'light', screen); talk = page.talk;
    screens[screen] = markup(page.document, lang); documents.push(page.document);
  }
  writeFileSync(join(OUT, lang + '.json'), JSON.stringify({ people: talk.people, ...screens }, null, 1) + '\n');
  for (const n of THUMBS) {
    execFileSync('cwebp', ['-quiet', '-q', '85', '-m', '6', '-crop', String(422 + 176 * n), '730', '150', '91', join(ROOT, `assets/shots/${lang}/start.webp`), '-o', join(OUT, `${lang}-${n}.webp`)]);
  }
}
// The same screens in every style and theme, so no rule of theirs is taken for unused.
for (const look of ['brutal', 'terminal', 'vapor', 'retro']) for (const theme of ['light', 'dark']) for (const screen of ['record', 'read']) documents.push((await open('en', look, theme, screen)).document);
documents.push((await open('en', 'ink', 'dark', 'read')).document);
writeFileSync(join(ROOT, 'phone.css'), `/* Written by tools/phone.mjs from the app's own style sheet (${TAG}). Do not edit. */\n` + voices() + DEFAULTS + sheet(documents));
console.log(Object.keys(LOCALES).length, 'languages');
process.exit(0);
