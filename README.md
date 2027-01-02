[![Netlify Status](https://api.netlify.com/api/v1/badges/40217e19-b8b2-44db-b433-21a738f6b0c3/deploy-status)](https://app.netlify.com/sites/teakadai/deploys)

# ☕ TeaKadai · GravityNull

**Tamil flash news on the go: fast, installable, and 100% ad-free.**

TeaKadai is a lightweight Progressive Web App (about 1 MB) that brings together the latest news from Tamil Nadu and around the world. It is a static site with no build step and no backend. Google Programmable Search finds the news, and a small optional Cloudflare Worker powers the in-app, ad-free **reader view**.

🔗 **Live:** [news.gravitynull.in](https://news.gravitynull.in) · Developed and maintained by Rooban K.

---

## Contents

- [Features](#-features)
- [How it works (at a glance)](#-how-it-works-at-a-glance)
- [Run it locally](#-run-it-locally)
- [Project structure](#-project-structure)
- [Configuration switches](#-configuration-switches)
- [Deploying](#-deploying)
- [Rolling back](#-rolling-back)
- [Further documentation](#-further-documentation)

---

## ✨ Features

| | Feature | What the reader gets |
|---|---|---|
| 📰 | **Rich news cards** | Site icon, publication name, how long ago it was published, a red **NEW** badge for fresh stories, the full headline, a clean summary and the author. |
| 📖 | **Reader view** | Tap a story and read it inside the app: no ads, pop-ups or trackers. Adjustable text size, follows dark mode, and there's always an "Open original" link. |
| 🗂️ | **Bottom tabs** | Tamil · Tech · Cinema · World · Market. |
| 🏷️ | **Bottom dock** | One row above the tabs: **share** · topic pills · **+** · **live time**. The pills are 15 one-tap topics (#இன்று, #JustIn, AI News, Gaming, Movies, OTT, Cricket, Election, #தேர்தல், Politics, #தமிழகம், #சென்னை, வானிலை, அறிக்கை, #கொரோனா). The **+** opens all of them in a panel above the row (it turns into **×** to close). |
| 🔎 | **Source filter** | **[All results] [Choose source ▾]**: one tap for everything, or pick Federal, Vikatan, The Hindu, News18, NDTV and more from a small dropdown list, each source with its own coloured initial badge. The dropdown turns blue while a source is chosen. |
| 🌗 | **Dark mode** | Follows the phone's setting until you choose. Applied before the first paint (no white flash), switches with a circular reveal, and stays in sync across tabs. |
| 📲 | **Installable PWA** | Add to home screen; works offline with a lite fallback page. |
| ♿ | **Accessible** | Keyboard focus rings, screen-reader labels, reduced-motion support, large tap targets. |

---

## 🧭 How it works (at a glance)

```mermaid
flowchart LR
    U([📱 Reader]) --> APP["TeaKadai app<br/>index.html · style.css · script.js"]
    APP -- search query --> CSE[Google Programmable Search]
    CSE -- results + page metadata --> APP
    APP -- builds --> CARDS[Rich news cards]
    CARDS -- "tap, reader view on" --> RV["Reader view<br/>reader/ + vendor/"]
    RV -- article URL --> W["Cloudflare Worker<br/>worker/reader-relay.js"]
    W -- fetch HTML --> PUB[(Publisher site)]
    W -- raw HTML as text --> RV
    RV -- Readability + DOMPurify --> CLEAN[Clean, ad-free article]
    CARDS -- "tap, reader view off" --> PUB
```

1. **Search.** Tabs, topics and the search box all just change the URL hash (`#gsc.q=…`). Google's search widget reads the hash and loads results.
2. **Rich cards.** Google also returns each page's metadata (`og:site_name`, full `og:title`, `og:description`, `author`). `script.js` uses it to rebuild each card.
3. **Reader view.** When it's switched on, tapping a card opens a full-screen reader instead of the publisher's page:
   - The Worker fetches the article's HTML. Browsers can't read other sites' pages directly.
   - Mozilla Readability extracts the story, and DOMPurify strips anything unsafe.
   - The clean article is shown in the app.

   Any failure offers **Open original**, so a link is never a dead end.

➡️ The full picture is in **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

---

## 🚀 Run it locally

No install or build step: serve the folder with any static file server.

```bash
# from the project root (pick one)
npx serve -l 8765 .
# or
python -m http.server 8765
```

Open **http://localhost:8765**. In VS Code you can use **Ctrl+Shift+P → "Simple Browser: Show"** and paste that address.

> **Reader view locally:** run the relay with `npx wrangler dev` inside `worker/`. Then point this browser at it from the DevTools console:
> `localStorage.setItem('tk-reader-endpoint', 'http://localhost:8787/')`
> The relay's `ALLOWED_ORIGINS` must include `http://localhost:8765`. See [docs/READER-VIEW.md](docs/READER-VIEW.md#-testing-locally).

---

## 📁 Project structure

```text
TeaKadai/
├── index.html            Main app: header, tabs, topic bar, search, skeleton, Google CSE callbacks
├── style.css             Design system + every component (shared by all pages)
├── script.js             Theme, navigation, topic bar, rich cards, reader view hooks
├── sidenav.html          Old side-menu content (iframe), still used by the older pages
├── offline.js            Service worker: network-first, offline fallback → lite.html
├── manifest.json         PWA manifest (name, icons, colours)
│
├── reader/               📖 Reader view UI (loaded only on first use)
│   ├── reader.js         Fetch → extract → sanitise → render; back button, text size
│   └── reader.css        Reader sheet styles (uses style.css tokens)
├── vendor/               Third-party libraries, unmodified (see vendor/README.md)
│   ├── Readability.js    @mozilla/readability 0.6.0 (Apache-2.0)
│   └── purify.min.js     DOMPurify 3.5.3 (Apache-2.0 / MPL-2.0)
├── worker/               ☁️ Cloudflare Worker: the reader relay
│   ├── reader-relay.js   Guarded fetch of article HTML
│   └── wrangler.toml     Worker name + allowed origins
│
├── docs/                 Architecture and reader-view operations guide
└── home/ news/ election/ search/ amp/ lite.html …   Older pages (share style.css and script.js)
```

---

## 🎛️ Configuration switches

Every new feature has an off switch. They are all either one-line constants in [`script.js`](script.js) or per-device browser settings.

| Switch | Where | Default | Effect |
|---|---|---|---|
| `TK_READER_ENDPOINT` | `script.js` | `''` (off) | Relay URL. **Empty = reader view and its header toggle are hidden; links open as before.** |
| `TK_RICH_RESULTS` | `script.js` | `true` | `false` = Google's standard result cards. |
| `TK_UNIFIED_MENU` | `script.js` | `true` | The ☰ button opens a drawer with the ads-free ribbon, quick actions (dark mode, reader mode, Live on X, donate), Facebook and Fork / Blog; the ⓘ button (top right) opens the About TeaKadai drawer. Used on the home and search pages; older pages keep `sidenav.html`. `false` = the old side menu and the separate dark-mode and reader buttons in the header come back. |
| `TK_X_LIST_URL` | `script.js` | the curated X list | Where the menu's **Live on X** tile links to. |
| `TK_DONATE_URL` | `script.js` | `''` | Donation page. Empty shows the **Support us** tile as "Soon"; set a link to turn it on. |
| `TK_SOURCE_HIDE` | `script.js` | `['X.COM', 'YouTurn', 'Malaimurasu']` | Sources left out of the source dropdown. X.COM isn't linked to any site in the Google search engine (same results as All); YouTurn and Malaimurasu return no results. |
| `TK_SOURCE_FEW` | `script.js` | `5` | Under this many results from a chosen source, a tip offers **All sources** and Tamil keywords (`TK_SOURCE_KEYWORDS`); a keyword keeps the source. |
| `TK_LOAD_MORE` | `script.js` | `true` | A **Load more news** button under the results in place of Google's page numbers; earlier pages stay on screen. `false` brings the page numbers back. |
| `TK_TAB_REFRESH` | `script.js` | `true` | Tapping the open bottom tab scrolls to the top; tapping it again at the top reruns that search (the icon spins until new results are in). `false`: scroll to top only. |
| `tk-reader-endpoint` | localStorage | unset | Turns reader view on **for this device only**, for testing before enabling it for everyone. |
| `tk-reader` | localStorage | unset | `off` / `on`: the menu's reader mode switch stores the user's choice here. |
| `tk-reader-size` | localStorage | `1` | Reader text size step (0–4). |
| `tk-theme` | localStorage | unset | `dark` / `light`; unset follows the OS. |
| `ALLOWED_ORIGINS` | `worker/wrangler.toml` | site origins | Which websites may use the relay. |

---

## 🌍 Deploying

| Part | How it deploys |
|---|---|
| **Web app** | Push to `main`; the host serves the repo as static files at `news.gravitynull.in` (see `CNAME`). |
| **Reader relay** | `cd worker && npx wrangler deploy` (needs a Cloudflare account, free plan is fine). Step-by-step: [docs/READER-VIEW.md](docs/READER-VIEW.md#-deploying-the-relay). |

**Before pushing a change to `style.css` or `script.js`, run `node tools/bump-assets.js`** and commit the result. Cloudflare caches those two files for about 10 minutes, so without it the live site can show the new page with the old stylesheet or script. The tool stamps every page's link with a fresh `?v=<timestamp>`, which is a URL no cache has stored yet.

The service worker is network-first, so visitors pick up the new files on their next online visit.

---

## ⏪ Rolling back

From fastest to most thorough:

1. **Turn a feature off:** set `TK_READER_ENDPOINT = ''` or `TK_RICH_RESULTS = false` in `script.js` and push.
2. **Revert a merge:** `git revert -m 1 <merge-commit>` and push.
3. **Return to a known state:** the tag **`pre-reader-view`** marks the app just before the reader and rich-card work began.

The full playbook, including the relay, is in [docs/READER-VIEW.md](docs/READER-VIEW.md#-rollback-playbook).

---

## 📚 Further documentation

| Document | Read it when you want to… |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Understand the components, data flows, design system, security model and service worker. |
| [docs/READER-VIEW.md](docs/READER-VIEW.md) | Deploy, enable, test, monitor, troubleshoot or roll back reader view. |
| [vendor/README.md](vendor/README.md) | Check or update the bundled third-party libraries. |

---

## 🔒 Security & privacy

- Served over HTTPS (TLS 1.3) through Cloudflare.
- No ads, no accounts, no tracking code of our own.
- Reader view never runs publisher scripts. Pages are parsed as inert documents and sanitised before display.
- The relay only answers this site, stores nothing, and forwards no cookies.
- Site icons on the cards come from Google's favicon service. Search already runs on Google, so no additional company sees what readers browse.

## 📄 License

See [LICENSE.md](LICENSE.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Bundled libraries keep their own licenses ([vendor/README.md](vendor/README.md)).
