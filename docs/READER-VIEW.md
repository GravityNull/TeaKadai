# 📖 Reader View: Operations Guide

Everything needed to **deploy, switch on, test, monitor, troubleshoot and roll back** TeaKadai's ad-free reader view.

> For *how it works inside*, see [ARCHITECTURE.md § 6](ARCHITECTURE.md#6-flow-reader-view).

---

## Contents

- [At a glance](#-at-a-glance)
- [Prerequisites](#-prerequisites)
- [Deploying the relay](#-deploying-the-relay)
- [Trying it on one device](#-trying-it-on-one-device)
- [Switching it on for everyone](#-switching-it-on-for-everyone)
- [Testing locally](#-testing-locally)
- [Using it (reader's point of view)](#-using-it-readers-point-of-view)
- [Monitoring](#-monitoring)
- [Limits & costs](#-limits--costs)
- [Troubleshooting](#-troubleshooting)
- [Rollback playbook](#-rollback-playbook)
- [Maintenance](#-maintenance)
- [Content & attribution](#-content--attribution)

---

## 🧩 At a glance

```mermaid
flowchart LR
    A[1 · Deploy relay<br/>wrangler deploy] --> B[2 · Test on your phone<br/>localStorage switch]
    B --> C[3 · Switch on for everyone<br/>TK_READER_ENDPOINT]
    C --> D[4 · Monitor<br/>wrangler tail]
    D -. problem? .-> R[⏪ Roll back<br/>set endpoint to '']
```

| Part | File | Role |
|---|---|---|
| Relay | `worker/reader-relay.js`, `worker/wrangler.toml` | Fetches article HTML for the app (browsers can't read other sites directly). |
| Reader UI | `reader/reader.js`, `reader/reader.css` | Full-screen sheet; loads on first use. |
| Libraries | `vendor/Readability.js`, `vendor/purify.min.js` | Extract the story; strip anything unsafe. |
| Switches & hooks | `script.js` (`TK_READER_ENDPOINT`, click handler, header toggle) | Decide when the reader opens. |

**Default state:** `TK_READER_ENDPOINT = ''`, so reader view and its header toggle are **hidden** and links behave exactly as before.

---

## ✅ Prerequisites

| Need | Notes |
|---|---|
| Cloudflare account | The free plan is enough. If `gravitynull.in` already uses Cloudflare, use that account. |
| Node.js 18+ | For `npx wrangler`. |
| Repo access | To change `TK_READER_ENDPOINT` and push. |

---

## ☁️ Deploying the relay

**1. Sign in to Cloudflare** (opens a browser window once):

```bash
npx wrangler login
```

**2. Check the allowed origins** in `worker/wrangler.toml`. These are the only websites allowed to use the relay:

```toml
[vars]
ALLOWED_ORIGINS = "https://news.gravitynull.in,https://gravitynull.in,https://www.gravitynull.in"
```

**3. Deploy:**

```bash
cd worker
npx wrangler deploy
```

Wrangler prints the relay's address, for example:

```text
https://teakadai-reader.<your-subdomain>.workers.dev
```

**4. Smoke test** (replace the address with yours):

```bash
RELAY="https://teakadai-reader.<your-subdomain>.workers.dev"

# ✅ Allowed origin → 200, text/plain, X-Final-URL header
curl -s -D - -o /dev/null -H "Origin: https://news.gravitynull.in" "$RELAY/?url=https://example.com/"

# ⛔ Unknown origin → 403
curl -s -o /dev/null -w "%{http_code}\n" -H "Origin: https://evil.example" "$RELAY/?url=https://example.com/"

# ⛔ Blocked target → {"error":"invalid url"}
curl -s -H "Origin: https://news.gravitynull.in" "$RELAY/?url=http://localhost/"
```

> **Optional:** serve the relay from your own domain (e.g. `reader.gravitynull.in`) by adding a Custom Domain to the Worker in the Cloudflare dashboard (**Workers & Pages → teakadai-reader → Settings → Domains & Routes**). Then use that address below.

---

## 📱 Trying it on one device

Turn it on **only for your own browser** on the live site, while every other visitor sees nothing new:

1. Open **https://news.gravitynull.in** on your phone or computer.
2. Open the browser console (desktop: **F12 → Console**; Android: remote debugging via `chrome://inspect`).
3. Run:

```js
localStorage.setItem('tk-reader-endpoint', 'https://teakadai-reader.<your-subdomain>.workers.dev/')
location.reload()
```

The 📖 reader switch appears left of the 🌙 button, and tapping a news card now opens it in reader view.

To **undo** on that device:

```js
localStorage.removeItem('tk-reader-endpoint'); location.reload()
```

### Test checklist

- [ ] English story opens with headline, source badge, author/date, images.
- [ ] Tamil story (e.g. *Puthiyathalaimurai*, *Vikatan* source filter) renders correctly.
- [ ] **← back** and the phone's back button both return to the same list and search.
- [ ] **A− / A+** change the text size, and it's remembered.
- [ ] **↗ Open original** opens the publisher in a new tab.
- [ ] A paywalled or non-article page shows the "isn't available" screen with **Open on ‹site›**.
- [ ] X / YouTube / Instagram results still open normally.
- [ ] Header switch off → links open on the publisher's site; on → reader again.
- [ ] Dark mode looks right in the reader.

---

## 🌍 Switching it on for everyone

1. In [`script.js`](../script.js) set the relay address:

   ```js
   const TK_READER_ENDPOINT = 'https://teakadai-reader.<your-subdomain>.workers.dev/';
   ```

2. Commit and push to `main`.
3. Visitors get it on their next online visit (the service worker is network-first).

Readers can still turn it off for themselves with the 📖 switch in the header.

---

## 🧪 Testing locally

Run the relay on your machine and allow your local preview's origin:

```bash
# terminal 1: relay on http://localhost:8787
cd worker
npx wrangler dev --var ALLOWED_ORIGINS:http://localhost:8765

# terminal 2: the app on http://localhost:8765
npx serve -l 8765 .
```

Then in the app's console:

```js
localStorage.setItem('tk-reader-endpoint', 'http://localhost:8787/'); location.reload()
```

> Never add `localhost` origins to the **deployed** `wrangler.toml`; keep them to `--var` during `wrangler dev`.

---

## 👆 Using it (reader's point of view)

| Control | Where | What it does |
|---|---|---|
| 📖 switch | Header, left of 🌙 | **Green dot** = on (news opens in the app); **slashed** = off (publisher's site). A toast confirms the change. |
| 📖 badge on a card | Top-right of each result | This story will open in reader view. |
| ← | Reader top bar | Back to the news list (the phone's back button works too). |
| A− / A+ | Reader top bar | Smaller / larger text (5 steps). |
| ↗ | Reader top bar | Open the original article in a new tab. |
| **Read on ‹site›** | End of article | Same as ↗, with the publisher's name. |

Links open the **normal** way (not in the reader) when:
- the switch is off,
- the link is to X/Twitter, YouTube, Instagram, Facebook, Threads, Telegram or WhatsApp,
- Ctrl/⌘/Shift/Alt is held or the middle mouse button is used.

---

## 📈 Monitoring

| What | How |
|---|---|
| Live request log | `cd worker && npx wrangler tail` |
| Requests, errors, CPU time | Cloudflare dashboard → **Workers & Pages → teakadai-reader → Metrics** |
| Past requests (URL, status, timing) | Same page → **Logs** tab. History is on via `[observability]` in `worker/wrangler.toml`; the free plan keeps a few days |
| What users see on failure | The "Reader view isn't available" screen, with an "Open original" button |

Status codes the relay returns:

| Code | Meaning |
|---|---|
| `200` | HTML returned (as `text/plain`) |
| `400` | URL refused (not http(s), IP address, localhost, odd port, redirect to a blocked URL) |
| `403` | Origin not in `ALLOWED_ORIGINS` |
| `405` | Not a GET request |
| `413` | Page over 3 MB |
| `415` | Not an HTML page |
| `502` | Publisher error, fetch failed, or too many redirects |
| `504` | Publisher took over 10 s |

---

## 💸 Limits & costs

| Item | Free plan |
|---|---|
| Requests | 100,000 per day. One article open = one request. |
| Over the limit | The relay errors until the daily reset, so readers see **Open original**. No charge. |
| CPU | Small per request; waiting on the publisher doesn't count. |
| Storage | None used. |

**Sites that may not work:** paywalls, pages that load their text with JavaScript, and sites that block automated fetches. These show the fallback screen.

---

## 🛠️ Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| No 📖 switch in the header | No endpoint set | Set `TK_READER_ENDPOINT`, or `tk-reader-endpoint` for testing. |
| Switch shows but taps open the publisher | Switch is off (slashed icon), or it's a skipped site | Tap the switch, or try another story. |
| Every article shows "isn't available" | Relay unreachable, or the origin isn't allowed | Open DevTools → Network: a `403` means fix `ALLOWED_ORIGINS`; a failed request means check the relay address and trailing `/`. |
| "The site took too long to respond" | Slow publisher | Expected occasionally; "Open original" works. |
| "Doesn't look like a news story" | Paywall, JavaScript-built page, or a non-article page | Expected; use "Open original". |
| Images missing in an article | Publisher blocks hot-linking | Nothing to fix on our side; text still shows. |
| Works locally, not live | Local origin allowed, live origin not | Make sure `ALLOWED_ORIGINS` includes `https://news.gravitynull.in` and redeploy. |
| Old behaviour after deploy | Cached `script.js` | Reload once while online; bump `CACHE_NAME` in `offline.js` if needed. |

---

## ⏪ Rollback playbook

Pick the **smallest** step that solves the problem:

| # | Situation | Action | Takes effect |
|---|---|---|---|
| 1 | One device misbehaving | `localStorage.setItem('tk-reader','off')` (or tap the switch) | Immediately, that device |
| 2 | Reader causing problems for everyone | Set `TK_READER_ENDPOINT = ''` in `script.js`, push | Next visit; switch and reader disappear |
| 3 | Rich cards causing problems | Set `TK_RICH_RESULTS = false` in `script.js`, push | Next visit; Google's standard cards return |
| 4 | Relay being abused or costing too much | Cloudflare dashboard → disable or delete the Worker (or `npx wrangler delete`) | Immediately; readers get "Open original" |
| 5 | Need the whole feature gone | `git revert -m 1 <merge-commit>` on `main`, push | Next visit |
| 6 | Return to the exact earlier state | Compare or restore from tag **`pre-reader-view`** | Next visit |

For step 6, restore the files as a **new commit** rather than rewriting history, because `main` is shared:

```bash
git fetch --tags
git diff pre-reader-view..main --stat            # 1. review everything that changed since the tag
git checkout pre-reader-view -- .                # 2. put every tracked file back to the tagged version
git rm -r -q reader vendor worker                # 3. remove the folders added since
git commit -m "Restore pre-reader-view state"    # 4. record it as a new commit
git push origin main
```

> ⚠️ Step 6 also undoes any **unrelated** changes made after the tag. Check the diff from step 1 first. Keep `docs/` and `README.md` if you still want the documentation.

---

## 🔧 Maintenance

| Task | How |
|---|---|
| Update Readability / DOMPurify | See [vendor/README.md](../vendor/README.md): `npm pack`, copy the files, test the checklist above. |
| Allow another site (e.g. a staging domain) | Add its exact origin to `ALLOWED_ORIGINS`, then `npx wrangler deploy`. |
| Skip another social/video site | Add it to `TK_READER_SKIP` in `script.js`. |
| Change timeouts / size cap | `TIMEOUT_MS`, `MAX_BYTES` in `worker/reader-relay.js`; `FETCH_TIMEOUT` in `reader/reader.js`. |

---

## ⚖️ Content & attribution

Reader view works like a browser's built-in reader mode, on request and for one reader at a time. To keep it fair to publishers:

- Every article shows the **publication name**, links to the **original** at the top and bottom, and credits "Article © ‹publisher›".
- Nothing is cached, stored or republished; the relay fetches the article each time it's opened.
- The relay identifies itself honestly (`TeaKadaiReader/1.0` user agent).
- If a publisher asks to be excluded, add their domain to `TK_READER_SKIP` so their links always open on their own site.
