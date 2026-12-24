// Writes every page of the site from locales/*.json. No dependencies.
// Usage: node build.mjs   (commit the result: GitHub Pages serves it as it is)
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const SITE = 'https://levirecorder.app';
const STORE = 'https://apps.apple.com/app/levi-meeting-audio-recorder/id6765791159?ct=website&amp;mt=12';
const PHONE = 'https://apps.apple.com/app/levi-meeting-audio-recorder/id6765791159?ct=website&amp;mt=8';
// English lives at the root: the app opens /contact and the store links to /privacy.html.
const LANGS = [
  { code: 'en', file: 'en', dir: '', name: 'English', og: 'en_US' },
  { code: 'pt', file: 'pt-BR', dir: 'pt/', name: 'Português', og: 'pt_BR' },
  { code: 'es', file: 'es', dir: 'es/', name: 'Español', og: 'es_ES' },
  { code: 'fr', file: 'fr', dir: 'fr/', name: 'Français', og: 'fr_FR' },
  { code: 'it', file: 'it', dir: 'it/', name: 'Italiano', og: 'it_IT' },
].map((l) => ({ ...l, t: JSON.parse(readFileSync(`locales/${l.file}.json`)) }));
const PAGES = { home: ['index.html', ''], contact: ['contact.html', 'contact'], privacy: ['privacy.html', 'privacy.html'] };

const esc = (s) => s.replace(/&(?!\w+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// A changed file gets a new address, so nobody sees a new page with an old style sheet.
const asset = (path) => `/${path}?v=${createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 8)}`;
const wordmark = readFileSync('assets/levi.svg', 'utf8').replace(/ style="[^"]*"/g, '').replace(/fill="white"/g, 'fill="currentColor"').replace('<svg', '<svg aria-hidden="true"').replace(/\n/g, '');

const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
// The app's styles, in the order and with the names of its own settings. Ink is the one the pages are written in.
const LOOKS = ['ink', 'brutal', 'terminal', 'vapor', 'retro'];
// One version for all the window images of a language: scripts build the addresses of the other styles.
const shotsVersion = Object.fromEntries(LANGS.map(({ code }) => [code, readdirSync(`assets/shots/${code}`).sort().reduce((h, f) => h.update(readFileSync(`assets/shots/${code}/${f}`)), createHash('sha256')).digest('hex').slice(0, 8)]));
// Light and dark are both in the page and CSS shows one. Lazy images that are not shown are never downloaded.
const shot = ({ code, t }, name, alt = t[name + '.alt']) => ['light', 'dark'].map((mode) =>
  `<img class="on-${mode}" data-shot="${name}" data-mode="${mode}" src="/assets/shots/${code}/${name}${mode === 'dark' ? '-dark' : ''}.webp?v=${shotsVersion[code]}" width="2332" height="1654" alt="${esc(alt)}" loading="lazy">`).join('');
// Runs before the first paint: the saved style and theme, and the right images from the start.
const first = ({ code }, page) => `
    (() => {
      const root = document.documentElement, dark = matchMedia('(prefers-color-scheme: dark)').matches;
      let theme, look;
      try { theme = localStorage.getItem('theme'); look = localStorage.getItem('look'); } catch {}
      if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
      if (${JSON.stringify(LOOKS.slice(1))}.includes(look)) root.dataset.look = look; else look = '';
      if (/iPhone/.test(navigator.userAgent)) root.dataset.iphone = '';
      const mode = root.dataset.mode = root.dataset.theme || (dark ? 'dark' : 'light');${page === 'home' ? `
      window.shotURL = (name, look, mode) => '/assets/shots/${code}/' + name + (look ? '-' + look : '') + (mode === 'dark' ? '-dark' : '') + '.webp?v=${shotsVersion[code]}';
      document.head.append(Object.assign(document.createElement('link'), { rel: 'preload', as: 'image', fetchPriority: 'high', href: shotURL('hero', look, mode) }));
      if (look) {
        // The page is written in Ink: dress each image as it is parsed, before it can load.
        const dress = () => document.querySelectorAll('img[data-shot]').forEach((i) => { const src = shotURL(i.dataset.shot, look, i.dataset.mode); if (i.getAttribute('src') !== src) i.src = src; });
        const seen = new MutationObserver(dress);
        seen.observe(root, { childList: true, subtree: true });
        document.addEventListener('DOMContentLoaded', () => { dress(); seen.disconnect(); });
      }` : ''}
    })();
  `;
// Each option is a small window drawn in its own style, as in the app's settings.
const picker = ({ t }, label) => `<fieldset class="looks" ${label}>
${LOOKS.map((look) => `        <label data-v="${look}"><input type="radio" name="look" value="${look}"${look === 'ink' ? ' checked' : ''}><i class="lk"></i><span>${t['look.' + look]}</span></label>`).join('\n')}
      </fieldset>`;
// Two screens of the iPhone app, live HTML from tools/phone.mjs: they follow the language, the style and the theme by themselves.
const screens = Object.fromEntries(LANGS.map(({ code }) => [code, JSON.parse(readFileSync(`assets/phone/${code}.json`))]));
const status = '<l-status><b>9:41</b><svg viewBox="0 0 66 13"><path d="M0 8.5h3V12H0zM5 6h3v6H5zM10 3.2h3V12h-3zM15 .5h3V12h-3zM30.500 2.600a10 10 0 0 1 7 2.800l1.200-1.300a11.800 11.800 0 0 0-16.400 0l1.200 1.300a10 10 0 0 1 7-2.800zm0 4a6 6 0 0 1 4.200 1.700L36 7a7.800 7.800 0 0 0-11 0l1.300 1.300a6 6 0 0 1 4.200-1.700zm0 5.400 2.200-2.300a3.100 3.100 0 0 0-4.400 0z"/><rect x="43.500" y=".5" width="19" height="11.500" rx="3.500" fill="none" stroke="currentColor" opacity=".4"/><path d="M64 4.500v3.600a2 2 0 0 0 0-3.600z" opacity=".5"/><rect x="45" y="2" width="16" height="8.500" rx="2.200"/></svg></l-status>';
const iphone = ({ code }, screen, cls) => `<div class="iphone ${cls}"><div class="glass"><div class="levi" data-platform="ios">${status}${screens[code][screen].replace(/assets\/phone\/[\w-]+\.webp/g, (path) => asset(path).slice(1))}</div></div></div>`;
// The table seen from above. Each voice leaves its seat towards the phone, in the color it gets in the transcript.
const arc = (x, y, r) => { const a = Math.atan2(300 - y, 300 - x), at = (d) => `${(x + r * Math.cos(a + d)).toFixed(1)} ${(y + r * Math.sin(a + d)).toFixed(1)}`; return `<path d="M${at(-.52)}A${r} ${r} 0 0 1 ${at(.52)}"/>`; };
const SEATS = [[123, 123], [477, 123], [477, 477], [123, 477]];
const table = ({ code }) => `<svg viewBox="0 0 600 600"><circle class="top-edge" cx="300" cy="300" r="250"/>${SEATS.map(([x, y], i) => `<g class="voice v${i + 1}"><circle cx="${x}" cy="${y}" r="13"/>${[42, 68, 94].map((r) => arc(x, y, r)).join('')}</g>`).join('')}</svg>${screens[code].people.map((name, i) => `<span class="seat s${i + 1}">${esc(name)}</span>`).join('')}`;
const icon = `<img class="icon" src="${asset('assets/icon.webp')}" width="320" height="320" alt="">`;

const url = (lang, page) => `/${lang.dir}${PAGES[page][1]}`;

function layout(lang, page, title, description, body, script = '') {
  const { t } = lang, here = SITE + url(lang, page);
  return `<!DOCTYPE html>
<html lang="${lang.file}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <script>${first(lang, page)}</script>
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${here}">
${LANGS.map((l) => `  <link rel="alternate" hreflang="${l.code}" href="${SITE}${url(l, page)}">`).join('\n')}
  <link rel="alternate" hreflang="x-default" href="${SITE}${url(LANGS[0], page)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Levi">
  <meta property="og:locale" content="${lang.og}">
  <meta property="og:url" content="${here}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:image" content="${SITE}/assets/shots/${lang.code}/og.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/assets/icon-180.png">
  <link rel="apple-touch-icon" href="/assets/icon-180.png">
  <link rel="preload" href="/assets/fonts/InterTight.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${asset('styles.css')}">
  <link rel="stylesheet" href="${asset('looks.css')}">${page === 'home' ? `
  <link rel="stylesheet" href="${asset('phone.css')}">` : ''}
  <script src="${asset('script.js')}" defer></script>${script}
</head>
<body>
  <header class="top"><div class="wrap">
    <a class="wordmark" href="${url(lang, 'home')}" aria-label="${esc(t['nav.home'])}">${icon}${wordmark}</a>
    <a class="suggest" hidden></a>
    <button class="theme" type="button" data-dark="${esc(t['nav.dark'])}" data-light="${esc(t['nav.light'])}" hidden><span class="on-light">${svg('M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z')}</span><span class="on-dark">${svg('M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4')}</span></button>
    <details class="langs">
      <summary aria-label="${esc(t['nav.language'])}: ${lang.name}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg><span>${lang.name}</span></summary>
      <ul>
${LANGS.map((l) => `        <li><a href="${url(l, page)}" lang="${l.file}" hreflang="${l.code}" data-suggest="${esc(l.t['nav.suggest'])}"${l === lang ? ' aria-current="true"' : ''}>${l.name}</a></li>`).join('\n')}
      </ul>
    </details>
  </div></header>

  <main>
${body}
  </main>

  <footer class="foot"><div class="wrap">
    <span>© 2026 Levi Recorder</span>
    <nav>
      <a href="${STORE}">${t['footer.appstore']}</a>
      <a href="${url(lang, 'privacy')}"${page === 'privacy' ? ' aria-current="page"' : ''}>${t['footer.privacy']}</a>
      <a href="${url(lang, 'contact')}"${page === 'contact' ? ' aria-current="page"' : ''}>${t['footer.contact']}</a>
    </nav>${page === 'home' ? `\n    <p>${t['footer.apple']}</p>` : `\n    ${picker(lang, `aria-label="${esc(t['styles.h2'])}"`)}`}
  </div></footer>
</body>
</html>
`;
}

// On a phone the store button cannot install a Mac app, so CSS swaps it for sharing the link.
// An iPhone can install its own app: there the opening starts with it (html[data-iphone]).
// The badge is Apple's own artwork, untouched, and their rules allow one per layout: the opening has it.
const badge = ({ code, t }) => `<a class="store badge" href="${STORE}"><img src="${asset(`assets/badges/${code}.svg`)}" width="219" height="56" alt="${esc(t.get)}"></a>`;
const get = (lang, { t } = lang, store = `<a class="btn store" href="${STORE}">${t.get}</a>`) => `<div class="get">
          ${store}
          <button class="btn share" type="button" data-copied="${esc(t['share.copied'])}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M7.5 7.5 12 3l4.5 4.5M6 11H5v10h14V11h-1"/></svg><span>${t.share}</span></button>
          <p>${t.req}</p>
        </div>`;

// What Levi transcribes. The model claims more; only these are offered and tested.
const SPOKEN = { English: 'en', Português: 'pt', Español: 'es', Français: 'fr', Italiano: 'it', Русский: 'ru', Українська: 'uk' };

function home(lang) {
  const { t } = lang;
  const scene = (name) => `
    <section class="scene wrap ${name}">
      <div class="say"><h2>${t[name + '.h2']}</h2><p>${t[name + '.p']}</p></div>
      <div class="stage">${shot(lang, name)}</div>
    </section>`;
  const faq = [1, 2, 3, 4].map((n) => `        <div><dt>${t['faq.q' + n]}</dt><dd>${t['faq.a' + n]}</dd></div>`).join('\n');
  const folder = svg('M3 6.5h6.5l2 2.5H21v10.5H3z'), audio = svg('M4 10v4M8 7v10M12 4v16M16 8v8M20 10.5v3'), text = svg('M5 6h14M5 10h14M5 14h14M5 18h8');
  return layout(lang, 'home', t['page.title'], t['page.description'], `
    <section class="hero">
      <div class="wrap intro">
        <h1>${t['hero.h1']}</h1>
        <div class="offer">
          <p class="free">${t['hero.free']}</p>
          ${get(lang, lang, badge(lang))}
          <p class="also"><a href="#iphone">${t['phone.also']}</a></p>
          <div class="get here"><a class="btn" href="${PHONE}">${t['phone.get']}</a><p>${t['phone.req']}</p></div>
        </div>
      </div>
      <div class="stage">${shot(lang, 'hero')}</div>
    </section>
${scene('start')}

    <section class="styles">
      <div class="wrap">
      <h2 id="looks">${t['styles.h2']}</h2>
      ${picker(lang, 'aria-labelledby="looks"')}
      </div>
      <div class="view">${shot(lang, 'hero', '')}</div>
    </section>
${['slides', 'search'].map(scene).join('\n')}

    <section class="phone wrap" id="iphone">
      <div class="say"><h2>${t['phone.h2']}</h2><p>${t['phone.p']}</p></div>
      <div class="get">
        <a class="btn" href="${PHONE}">${t['phone.get']}</a>
        <p>${t['phone.req']}</p>
      </div>
      <div class="room" role="img" aria-label="${esc(t['phone.alt'])}">
        <div class="talk">${table(lang)}${iphone(lang, 'record', 'on-table')}</div>
        ${iphone(lang, 'read', 'in-hand')}
      </div>
    </section>

    <section class="spoken wrap">
      <div class="say"><h2>${t['spoken.h2']}</h2><p>${t['spoken.p']}</p></div>
      <ul>
${t['spoken.list'].split(', ').map((name) => `        <li lang="${SPOKEN[name]}">${name}</li>`).join('\n')}
      </ul>
    </section>

    <section class="yours wrap">
      <div class="pair">
        <div class="say"><h2>${t['files.h2'].split(/(?<=\.) /).map((s) => `<span>${s}</span>`).join(' ')}</h2><p>${t['files.p']}</p></div>
        <div class="files">
          <p>${folder}<b>meeting_2026-12-15_10-00-00</b></p>
          <ul>
            <li>${audio}<b>.m4a</b><span>${t['files.audio']}</span></li>
            <li>${text}<b>.txt</b><span>${t['files.text']}</span></li>
            <li>${folder}<b>slides</b><span>${t['files.slides']}</span></li>
          </ul>
        </div>
      </div>
      <div class="pair">
        <div class="say"><h2>${t['ai.h2']}</h2><p>${t['ai.p']}</p></div>
        <pre class="sample">${esc(t['ai.sample'])}</pre>
      </div>
    </section>

    <section class="faq wrap">
      <h2>${t['faq.h2']}</h2>
      <dl>
${faq}
      </dl>
    </section>

    <section class="last wrap">
      ${icon}
      <h2>${t['hero.free']}</h2>
      ${get(lang)}
    </section>`);
}

function contact(lang) {
  const { t } = lang, f = (k) => t['contact.form.' + k];
  // Field names, the Turnstile widget and the hidden trap are part of the spam controls (README).
  return layout(lang, 'contact', t['contact.page.title'], t['contact.page.description'], `
    <div class="contact wrap">
      <h1>${t['contact.title']}</h1>
      <form id="contactForm" action="https://levi-contact.infinitybuilder.workers.dev" method="POST" novalidate
        data-sending="${esc(t['contact.sending'])}" data-err-generic="${esc(t['contact.err.generic'])}" data-err-connection="${esc(t['contact.err.connection'])}">
        <input type="checkbox" name="botcheck" style="display:none" tabindex="-1" autocomplete="off">
        <div class="kinds">
${['feedback', 'support', 'contact'].map((k, i) => `          <label><input type="radio" name="type" value="${k}"${i ? '' : ' checked'}><span>${t['contact.tab.' + k]}</span></label>`).join('\n')}
        </div>
        <label>${f('name_label')}<input type="text" name="name" autocomplete="name" required></label>
        <label>${f('email_label')}<input type="email" name="email" autocomplete="email" required></label>
        <label>${f('msg_label')}<textarea name="message" rows="6" placeholder="${esc(f('msg_placeholder'))}" required></textarea></label>
        <!-- Turnstile widget "levirecorder-contact". The site key is public; the matching secret is the Worker's TURNSTILE_SECRET_KEY. -->
        <div id="turnstile" data-sitekey="0x4AAAAAAEFKp-Z23LwCv19W" data-action="contact"></div>
        <p class="error" id="formError" role="alert" hidden></p>
        <button type="submit" class="btn">${f('submit')}</button>
        <p class="note">${f('note')}</p>
      </form>
      <div class="sent" id="contactSuccess" tabindex="-1" hidden>
        <h2>${t['contact.success.h2']}</h2>
        <p>${t['contact.success.p']}</p>
        <a href="${url(lang, 'home')}">${t['contact.success.btn']}</a>
      </div>
    </div>`, `
  <script src="${asset('contact.js')}" defer></script>
  <script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&amp;onload=renderTurnstile" defer></script>`);
}

function privacy(lang) {
  const { t } = lang;
  const sections = ['s1', 's2', 's11', 's12', 's3', 's4', 's5', 's13', 's6', 's10', 's7', 's8', 's9'].map((s) => `
      <section>
        <h2>${t[`privacy.${s}.h2`]}</h2>
${['p', 'p1', 'p2', 'p3'].map((p) => t[`privacy.${s}.${p}`]).filter(Boolean).map((p) => `        <p>${p.replace('href="contact.html"', `href="${url(lang, 'contact')}"`)}</p>`).join('\n')}
      </section>`).join('');
  return layout(lang, 'privacy', t['privacy.page.title'], t['privacy.page.description'], `
    <article class="policy wrap">
      <header>
        <h1>${t['privacy.title']}</h1>
        <p class="lead">${t['privacy.lead']}</p>
        <p class="note">${t['privacy.eyebrow']}</p>
      </header>${sections}
    </article>`);
}

for (const lang of LANGS) {
  if (lang.dir) mkdirSync(lang.dir, { recursive: true });
  for (const [page, make] of Object.entries({ home, contact, privacy })) {
    const html = make(lang);
    if (html.includes('undefined')) throw new Error(`missing text in ${lang.code} ${page}`);
    writeFileSync(lang.dir + PAGES[page][0], html);
  }
}

const entry = (lang, page) => `  <url>
    <loc>${SITE}${url(lang, page)}</loc>
${LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${l.code}" href="${SITE}${url(l, page)}"/>`).join('\n')}
  </url>`;
writeFileSync('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${Object.keys(PAGES).flatMap((page) => LANGS.map((l) => entry(l, page))).join('\n')}
</urlset>
`);
writeFileSync('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`${LANGS.length * 3} pages, sitemap.xml, robots.txt`);
