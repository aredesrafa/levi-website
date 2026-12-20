# Levi Recorder — Marketing Website

Static marketing site for **Levi Meeting Audio Recorder**, served at
**https://levirecorder.app**. Plain HTML/CSS/JS (no framework, no build step)
plus a small Cloudflare Worker that backs the contact form.

## Stack

- **Static pages:** `index.html`, `contact.html`, `privacy.html`.
- **Styles:** `styles.css` (home), `contact.css`, `privacy.css`.
- **Scripts:** `script.js` (home interactions),
  `contact.js` (contact form), `i18n.js` (localization).
- **Localization:** `locales/*.json` (en, pt-BR, es, it, fr) loaded by `i18n.js`.
- **Contact backend:** `worker/` — Cloudflare Worker `levi-contact` that
  receives the form POST and sends mail via the Resend API.

## Local development

It is a static site, so any static server works:

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

`localhost:8000` / `127.0.0.1:8000` are already in the Worker's CORS allow-list,
so the contact form works locally against the deployed Worker.

## Deploy

- **Site:** hosted on **GitHub Pages**. Pushing to **`main`** triggers the
  automatic Pages build/publish — there is no `.github/workflows`; Pages serves
  the branch directly. The custom domain is pinned by the `CNAME` file
  (`levirecorder.app`).
- **Contact Worker:** deployed separately with Wrangler from `worker/`:

  ```bash
  cd worker && npx wrangler deploy
  ```

  The Worker needs a `RESEND_API_KEY` secret (`npx wrangler secret put
  RESEND_API_KEY`). The form posts to
  `https://levi-contact.infinitybuilder.workers.dev`.

### Contact form spam controls

In August 2026 a bot drove this form as an **open spam relay**: it submitted in
a loop with a rotating sender address, and the Worker's auto-confirmation
mailed "We received your message" to each of those third-party addresses.
Two rules came out of that and must not be relaxed:

1. **Never send email to an address that came from the form.** The form is
   unauthenticated, so that address is unverified and may belong to anyone.
   The submitter gets the on-page success state, not an email.
2. **A submission that cannot be proven human does not send.** Turnstile
   failing, erroring, or being unconfigured all reject the submission.

The Worker drops spam before it reaches Resend, since every email it sends comes
from our own domain — a Resend suppression entry cannot stop the inbox
notification, which is addressed to us.

| Control | Where | Behaviour |
| --- | --- | --- |
| Kill switch | `CONTACT_FORM_ENABLED` var | `"0"` → `503`, nothing sent, checked first |
| Bot check | Turnstile + `TURNSTILE_SECRET_KEY` | Fail/error/unconfigured → `403`/`503` |
| Honeypot | `botcheck` field | Silently accepted, nothing sent |
| Burst limit | `CONTACT_RATE_LIMITER` binding | 3 submissions/min per IP, then `429` |
| Daily quota | `CONTACT_QUOTA` KV namespace | 5 submissions/day per IP, then `429` |
| Sender blocklist | `BLOCKED_SENDERS` var | Silently accepted, nothing sent |
| Link flood | `MAX_LINKS_IN_MESSAGE` | More than 3 links is silently dropped |

A blocklist only catches addresses that repeat, so it is the weakest control
here — the August bot never reused one. Turnstile is what actually stops that.

### Turnstile

The widget is `levirecorder-contact` in the Cloudflare dashboard
(Turnstile → Edit Widget), mode **Managed**, with three hostnames:
`levirecorder.app`, `www.levirecorder.app`, `localhost`. Its site key is public
and lives on the `.cf-turnstile` div in `contact.html`.

`localhost` is there so the form can be exercised against
`python3 -m http.server 8000`; the manual widget flow does not add it for you,
only the "Set up with Spin" flow does.

The secret key is a Worker secret and is never committed:

```bash
cd worker && npx wrangler secret put TURNSTILE_SECRET_KEY
```

Rotate it from the same Edit Widget page ("Rotate Secret Key", at most once
every 2 hours; the old key keeps working during the swap).

Tokens are single-use, so `contact.js` calls `turnstile.reset()` after every
failed submit; without that, a retry would reuse a spent token and always fail.

Both limiters key on the IPv4 address, or on the **/64 prefix** for IPv6, since
a sender rotates freely inside their own /64.

The daily quota is a KV counter because the `ratelimit` binding only accepts a
10s or 60s window. KV reads can be up to a minute stale, so a burst may slip a
few past the cap — the 3/min burst guard is what bounds that overshoot, and it
also keeps a flood from exhausting the KV write quota. If KV fails, the quota
check fails open so an outage cannot take the contact form down.

To block an address or a whole domain, edit `BLOCKED_SENDERS` in
`worker/wrangler.toml` and redeploy:

```toml
BLOCKED_SENDERS = "bot@spam.com, casino.ru"
```

Entries match the full address or the bare domain, are case-insensitive, and
ignore plus-addressing (`bot+tag@spam.com` is caught by `bot@spam.com`).

Blocked submissions return `success: true` on purpose — a bot that sees a
rejection starts probing for the rule that stopped it. Drops are visible in
`npx wrangler tail`.

## Measurement

The site has no analytics or advertising trackers. The only signal is the App Store
campaign token below.

### App Store campaign tracking

Download links default to `?ct=website&mt=12`. The `ct` (campaign text) shows up
in **App Store Connect → Analytics → Acquisition**, and `mt=12` routes to the Mac
App Store.

To attribute *installs* to a paid channel, the campaign flows through the site,
not straight to the App Store (the visitor must land on the site for the macOS
download conversion to fire):

```
ad  →  levirecorder.app/?ct=googleads  →  apps.apple.com/...?ct=googleads&mt=12
```

`script.js` reads an incoming `ct` (and optional `pt`) from the landing URL and
**rewrites every App Store link** to carry that token, overriding the default
`ct=website`. Without this the token would stay on the landing page and never
reach the App Store, so paid installs would be miscredited to "website".

## File map

```
index.html / contact.html / privacy.html   pages
styles.css / contact.css / privacy.css      styles
script.js                                    home interactions
contact.js                                   contact form
i18n.js + locales/*.json                     localization (en, pt-BR, es, it, fr)
assets/                                       images, logos, icons
worker/                                       Cloudflare Worker (contact → Resend)
CNAME                                         custom domain (levirecorder.app)
```
