/* Levi: shared by every page. The pages are complete without it. */

// Two choices dress the site, and both stay in this browser.
// Theme: follows the system until the button says otherwise; choosing what the
// system already uses goes back to following it. Style: Ink, or one of the app's.
const root = document.documentElement;
const system = matchMedia('(prefers-color-scheme: dark)');
const currentTheme = () => root.dataset.mode;
const currentLook = () => root.dataset.look || '';
const themeButton = document.querySelector('.theme');
const radios = [...document.querySelectorAll('.looks input')];
const picker = document.querySelector('.looks');
const shots = [...document.querySelectorAll('img[data-shot]')];
const save = (key, value) => { try { value ? localStorage.setItem(key, value) : localStorage.removeItem(key); } catch {} };
const label = () => {
  themeButton.title = themeButton.dataset[currentTheme() === 'dark' ? 'light' : 'dark'];
  themeButton.setAttribute('aria-label', themeButton.title);
  radios.forEach((r) => { r.checked = r.value === (currentLook() || 'ink'); });
};

// The images of one style in one theme, downloaded once and kept ready. Resolves
// when the ones on screen can be shown; the others keep coming meanwhile.
const ready = new Map();
function fetchShots(look, mode) {
  const near = new Set(shots.filter((i) => { const r = i.getBoundingClientRect(); return r.width && r.bottom > -200 && r.top < innerHeight + 200; }).map((i) => i.dataset.shot));
  return Promise.all([...new Set(shots.map((i) => i.dataset.shot))].sort((a, b) => near.has(b) - near.has(a)).map((name) => {
    const src = shotURL(name, look, mode);
    if (!ready.has(src)) {
      const image = Object.assign(new Image(), { src }), done = image.decode().then(() => image);
      done.catch(() => ready.delete(src));
      ready.set(src, done);
    }
    return near.has(name) && ready.get(src);
  }));
}

// Changes everything at once, when the new images on screen are ready: no empty
// window, none left in the old style. The picker stays where the person sees it.
let turn = 0;
const want = { look: currentLook(), theme: root.dataset.theme || '' };
async function wear(choice) {
  const { look, theme } = Object.assign(want, choice), mine = ++turn, mode = theme || (system.matches ? 'dark' : 'light');
  const option = radios.find((r) => r.value === (look || 'ink'))?.parentElement;
  const waiting = setTimeout(() => option?.setAttribute('aria-busy', 'true'), 150);
  try { await fetchShots(look, mode); } catch { if (mine === turn) { Object.assign(want, { look: currentLook(), theme: root.dataset.theme || '' }); label(); } return; } finally { clearTimeout(waiting); option?.removeAttribute('aria-busy'); }
  if (mine !== turn) return;
  save('look', look);
  save('theme', theme);
  const change = () => {
    const before = picker.getBoundingClientRect(), inView = before.bottom > 0 && before.top < innerHeight;
    if (theme) root.dataset.theme = theme; else delete root.dataset.theme;
    if (look) root.dataset.look = look; else delete root.dataset.look;
    root.dataset.mode = mode;
    shots.forEach((i) => { i.src = shotURL(i.dataset.shot, look, i.dataset.mode); });
    label();
    if (inView) scrollBy({ top: picker.getBoundingClientRect().top - before.top, behavior: 'instant' });
    document.dispatchEvent(new Event('themechange'));
  };
  if (document.startViewTransition && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.startViewTransition(change).ready.catch(() => {});
  } else change();
}

themeButton.addEventListener('click', () => {
  const now = want.theme || (system.matches ? 'dark' : 'light'), next = now === 'dark' ? 'light' : 'dark';
  wear({ theme: next === (system.matches ? 'dark' : 'light') ? '' : next });
});
radios.forEach((radio) => {
  const look = radio.value === 'ink' ? '' : radio.value;
  radio.addEventListener('change', () => wear({ look }));
  // Pointing at an option or reaching it with the keyboard is enough to start downloading it.
  radio.parentElement.addEventListener('pointerenter', () => { fetchShots(look, currentTheme()).catch(() => {}); });
});
picker.addEventListener('focusin', () => {
  const at = radios.findIndex((r) => r.checked);
  for (const r of [radios.at(at - 1), radios[(at + 1) % radios.length]]) fetchShots(r.value === 'ink' ? '' : r.value, currentTheme()).catch(() => {});
});
system.addEventListener('change', () => wear());
// Another tab changed it, or the browser brought back a page from before the change.
const reread = () => {
  try {
    const theme = localStorage.getItem('theme'), look = localStorage.getItem('look');
    wear({ look: radios.some((r) => r.value === look) ? look : '', theme: theme === 'light' || theme === 'dark' ? theme : '' });
  } catch {}
};
addEventListener('storage', reread);
addEventListener('pageshow', (e) => { if (e.persisted) reread(); });
themeButton.hidden = false;
label();

// App Store campaign: ?ct= (and the optional ?pt=) on the landing address
// replaces the default ct=website on every store link, so App Store Connect
// credits the install to that campaign.
const campaign = new URLSearchParams(location.search);
document.querySelectorAll('a[href*="apps.apple.com"]').forEach((link) => {
  const url = new URL(link.href);
  for (const key of ['ct', 'pt']) if (campaign.get(key)) url.searchParams.set(key, campaign.get(key));
  link.href = url;
});

// "Send to my Mac": the phone's own share sheet, or the link copied.
document.querySelectorAll('.share').forEach((button) => {
  const label = button.querySelector('span'), text = label.textContent;
  button.addEventListener('click', async () => {
    const url = document.querySelector('link[rel=canonical]').href + (campaign.get('ct') ? '?ct=' + encodeURIComponent(campaign.get('ct')) : '');
    if (navigator.share) return navigator.share({ title: document.title, url }).catch(() => {});
    try { await navigator.clipboard.writeText(url); } catch { return prompt(text, url); }
    label.textContent = button.dataset.copied;
    setTimeout(() => { label.textContent = text; }, 2500);
  });
});

// The voices around the table speak once, when the table comes into view.
const room = document.querySelector('.room');
if (room) new IntersectionObserver(([entry], seen) => { if (entry.isIntersecting) { room.classList.add('speaking'); seen.disconnect(); } }, { threshold: .35 }).observe(room.firstElementChild);

// Offers the visitor's own language instead of switching the page under them.
const langs = document.querySelector('.langs');
const options = [...langs.querySelectorAll('a')];
const wanted = (navigator.languages || [navigator.language]).map((l) => options.find((a) => a.hreflang === l.slice(0, 2).toLowerCase())).find(Boolean);
if (wanted && !wanted.hasAttribute('aria-current')) {
  const offer = document.querySelector('.suggest');
  Object.assign(offer, { href: wanted.href, lang: wanted.lang, textContent: wanted.dataset.suggest, hidden: false });
}
// The campaign and the menu survive a change of language.
options.concat(document.querySelector('.suggest')).forEach((a) => { if (a.href) a.href += location.search; });
document.addEventListener('click', (e) => { if (!langs.contains(e.target)) langs.open = false; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && langs.open) { langs.open = false; langs.querySelector('summary').focus(); } });
