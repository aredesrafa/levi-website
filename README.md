# Levi Recorder: website

The site of **Levi**, served at **https://levirecorder.app**: plain HTML, CSS
and JS, plus a small Cloudflare Worker behind the contact form.

## How it is made

Three pages (home, contact, privacy) in five languages. `build.mjs` writes all
fifteen, `sitemap.xml` and `robots.txt` from the texts in `locales/*.json`:

```bash
node build.mjs
```

**Never edit the generated pages by hand**: change `locales/` (text),
`build.mjs` (structure) or `styles.css`, run the build and commit the result.
`build.mjs` has no dependencies to install.

| Language | Home | Contact | Privacy |
| --- | --- | --- | --- |
| English | `/` | `/contact` | `/privacy.html` |
| Portuguese, Spanish, French, Italian | `/pt/`, `/es/`, `/fr/`, `/it/` | `/pt/contact`… | `/pt/privacy.html`… |

`/contact` and `/privacy.html` must keep working: the Mac app opens the first
and the App Store listing points to the second.

Nobody is redirected by language. When the browser prefers another language the
site has, the header offers a link to it.

### Images

`tools/shots.mjs` photographs the real window page of the app, with invented
meetings: four windows, in five languages, five styles, light and dark (200
files, about 16 MB), plus one sharing image per language.

```bash
node tools/shots.mjs                                  # everything, about 15 minutes
LOOKS=retro MODES=dark node tools/shots.mjs pt hero   # or only a part
node build.mjs                                        # afterwards: image addresses carry a hash
```

It reads the page from a git tag of the `levi` repo (`LEVI_TAG`, default
`mac-2.0.0-28`) and the meetings from `levi-marketing/capturas`, both expected
under `~/Developer/LABS` (`LABS` changes that). It needs Google Chrome and
`cwebp`. Show only what the published version of the app has.

### The iPhone screens

The two phones in the "iPhone" section are not pictures: `tools/phone.mjs` runs
the real page of the iPhone app, with the conversation that comes with it, and
writes the screens as HTML (`assets/phone/`) and what they use of the app's
style sheet (`phone.css`). They stay sharp at any size and follow the language,
the style and the theme of the site. Do not edit either by hand.

```bash
npm install --no-save jsdom postcss
node tools/phone.mjs   # LEVI_IOS_TAG picks another version of the app
node build.mjs
```

The table, the seats and the voices around the phone are in `build.mjs` and
`styles.css` (`.room`). Each voice has the color it gets in the transcript.

### Styles, light and dark

The site wears the five styles of the app. Ink is `styles.css` and the default;
Brutal, Terminal, Vaporwave and Retrofuturism are in `looks.css`, with colors
and shapes copied from the app's `meeting-window/page/style.css`. When a style
changes in the app, change it here and redo the images.

- The picker is in the middle of the home page and in the footer of the others.
  Light and dark follow the system until the header button says otherwise.
- Both choices stay in the browser (`localStorage.look` and `.theme`), as the
  privacy policy says. The script in the `<head>` applies them before the first
  paint; without JavaScript the site is in Ink and follows the system.
- A first visit downloads Ink only. Another style's images come when the person
  points at it, and the change happens once they are ready.
- Behind the windows there is always a background that contrasts with them. The
  app icon is always the black one, and Apple's badge never changes.
- The app uses system fonts, so the styles do too (Times New Roman, Geneva,
  Futura, Avenir Next, SF Mono). Where they do not exist the page downloads free
  ones from `assets/fonts/`: Liberation Serif, Outfit and JetBrains Mono.

### Rules of the content

- No trackers and no third-party requests, except the Cloudflare check on the
  contact page. The font is served from `assets/fonts/`.
- Do not promise that nothing ever leaves the Mac: the person may keep the
  folder in a service that syncs.
- `assets/badges/` holds Apple's Mac App Store badges, from
  `toolbox.marketingtools.apple.com`. Do not redraw them. Apple asks for one per
  layout, at least 40px tall, with a quarter of the height free around it and the
  credit line in the footer; that is why the closing button is plain text.
- Transcription covers seven languages (Portuguese, English, Spanish, French,
  Italian, Russian, Ukrainian). German is only in the app's menus.
- Slide capture is off until the person turns it on, and may miss slides with
  little text or very quick ones: never promise "every slide".
- In Portuguese, "bot", never "robô".

## Local development

```bash
node tools/serve.mjs 8000   # then open http://localhost:8000
```

It answers like GitHub Pages (`/contact` serves `contact.html`). Only
`localhost:8000` and `127.0.0.1:8000` are in the Worker's CORS allow-list. From
another port the browser hides the Worker's answer, **but the message is still
sent**, so do not submit the form just to try it.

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
and lives on the `.cf-turnstile` div, written by `build.mjs`.

`localhost` is there so the form can be exercised against
a local server; the manual widget flow does not add it for you,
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

Download links default to `?ct=website&mt=12` (the iPhone ones, `mt=8`). The `ct` (campaign text) shows up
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

On a phone the store button becomes "Send to my Mac", which shares the page's
address (keeping `ct`) and asks for nothing. On an iPhone the opening offers the
iPhone app first.

## File map

```
build.mjs + locales/*.json                   source of every page
index.html, contact.html, privacy.html       generated, English
pt/ es/ fr/ it/                              generated, other languages
sitemap.xml, robots.txt                      generated
styles.css                                   every page, in Ink
looks.css                                    the app's other four styles
phone.css, assets/phone/                     iPhone screens of the home page, generated
script.js                                    styles and theme, campaign links, sharing, language menu
contact.js                                   contact form
assets/                                      font, icon, wordmark, images
tools/shots.mjs, tools/serve.mjs             image generator, local preview
tools/phone.mjs                              iPhone screens generator
worker/                                      Cloudflare Worker (contact → Resend)
CNAME                                        custom domain (levirecorder.app)
```
