/* Levi: shared by every page. The pages are complete without it. */

// Light and dark follow the system. The button overrides that, and choosing what
// the system already uses goes back to following it.
const root = document.documentElement;
const system = matchMedia('(prefers-color-scheme: dark)');
const currentTheme = () => root.dataset.theme || (system.matches ? 'dark' : 'light');
const themeButton = document.querySelector('.theme');
function themeChanged() {
  themeButton.setAttribute('aria-label', themeButton.dataset[currentTheme() === 'dark' ? 'light' : 'dark']);
  themeButton.title = themeButton.getAttribute('aria-label');
  document.dispatchEvent(new Event('themechange'));
}
themeButton.addEventListener('click', () => {
  const next = currentTheme() === 'dark' ? 'light' : 'dark', asSystem = next === (system.matches ? 'dark' : 'light');
  if (asSystem) delete root.dataset.theme; else root.dataset.theme = next;
  try { asSystem ? localStorage.removeItem('theme') : localStorage.setItem('theme', next); } catch {}
  themeChanged();
});
system.addEventListener('change', themeChanged);
// Another tab changed it, or the browser brought back a page from before the change.
const reread = () => {
  let saved; try { saved = localStorage.getItem('theme'); } catch { return; }
  if (saved === 'light' || saved === 'dark') root.dataset.theme = saved; else delete root.dataset.theme;
  themeChanged();
};
addEventListener('storage', reread);
addEventListener('pageshow', (e) => { if (e.persisted) reread(); });
themeButton.hidden = false;
themeChanged();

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
