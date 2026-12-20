/* Levi: contact form. The spam controls are described in README.md. */
const form = document.getElementById('contactForm');
const error = document.getElementById('formError');
const submit = form.querySelector('[type=submit]');
const submitText = submit.textContent;

// Cloudflare's check, in the theme of the page. It calls this when it is ready.
const box = document.getElementById('turnstile');
let widget, shown;
window.renderTurnstile = () => {
  const theme = currentTheme();
  if (!window.turnstile || theme === shown) return;
  if (widget) turnstile.remove(widget);
  shown = theme;
  widget = turnstile.render(box, { sitekey: box.dataset.sitekey, action: box.dataset.action, theme });
};
document.addEventListener('themechange', window.renderTurnstile);

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const missing = [...form.querySelectorAll('[required]')].filter((field) => {
    const bad = !field.value.trim() || !field.checkValidity();
    field.setAttribute('aria-invalid', bad);
    return bad;
  });
  if (missing.length) return missing[0].focus();

  submit.disabled = true;
  submit.textContent = form.dataset.sending;
  error.hidden = true;
  let failure;
  try {
    const res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
    const data = await res.json();
    if (!res.ok || !data.success) failure = data.message || form.dataset.errGeneric;
  } catch {
    failure = form.dataset.errConnection;
  }
  submit.disabled = false;
  submit.textContent = submitText;
  if (failure) {
    error.textContent = failure;
    error.hidden = false;
    if (widget) turnstile.reset(widget); // tokens are single-use
    return;
  }
  form.hidden = true;
  const sent = document.getElementById('contactSuccess');
  sent.hidden = false;
  sent.focus();
});

form.addEventListener('input', (e) => e.target.removeAttribute('aria-invalid'));
