/* Levi: contact form. The spam controls are described in README.md. */
const form = document.getElementById('contactForm');
const error = document.getElementById('formError');
const submit = form.querySelector('[type=submit]');
const label = submit.textContent;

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
  submit.textContent = label;
  if (failure) {
    error.textContent = failure;
    error.hidden = false;
    window.turnstile?.reset(); // tokens are single-use
    return;
  }
  form.hidden = true;
  const sent = document.getElementById('contactSuccess');
  sent.hidden = false;
  sent.focus();
});

form.addEventListener('input', (e) => e.target.removeAttribute('aria-invalid'));
