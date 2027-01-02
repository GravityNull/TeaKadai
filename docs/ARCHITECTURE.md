# 🏗️ TeaKadai Architecture

How the app is put together, how data moves through it, and why it is built this way.

> **In one sentence:** TeaKadai is a static PWA. It uses Google Programmable Search as its news engine, rebuilds the results into rich cards in the browser, and can show articles in an ad-free reader through a tiny Cloudflare Worker relay.

---

## Contents

1. [Design principles](#1-design-principles)
2. [System overview](#2-system-overview)
3. [Components](#3-components)
4. [Flow: loading news](#4-flow-loading-news)
5. [Flow: rich result cards](#5-flow-rich-result-cards)
6. [Flow: reader view](#6-flow-reader-view)
7. [Theming & design system](#7-theming--design-system)
8. [Service worker & offline](#8-service-worker--offline)
9. [Security model](#9-security-model)
10. [Performance budget](#10-performance-budget)
11. [Browser storage reference](#11-browser-storage-reference)
12. [Older pages](#12-older-pages)

---

## 1. Design principles

| Principle | What it means in practice |
|---|---|
| **Static first** | No build step, no server of our own for the app. Any static host can serve it. |
| **Light by default** | Core app ≈ 1 MB. Heavy parts (reader view ≈ 130 KB) load only when first used. |
| **Never a dead end** | Every enhancement falls back to the default behaviour: Google's card, the publisher's page. |
| **Reversible** | Every feature has an off switch; rollback never needs a code rewrite. |
| **Safe with third-party content** | Publisher HTML is treated as data: never executed, always sanitised. |
| **Ad-free** | No ad scripts of our own, and the reader strips ads from articles. |

---

## 2. System overview

```mermaid
flowchart TB
    subgraph Browser["📱 Browser (the PWA)"]
        direction TB
        HTML[index.html<br/>layout + CSE callbacks]
        CSS[style.css<br/>design tokens + components]
        JS[script.js<br/>behaviour]
        SW[offline.js<br/>service worker]
        subgraph Lazy["Loaded on first reader use"]
            RJS[reader/reader.js]
            RCSS[reader/reader.css]
            RB[vendor/Readability.js]
            DP[vendor/purify.min.js]
        end
        NAV[sidenav.html<br/>side menu iframe]
    end

    CSE[(Google Programmable<br/>Search)]
    FAV[(Google favicon<br/>service)]
    WK[☁️ Cloudflare Worker<br/>reader-relay.js]
    PUB[(Publisher websites)]

    HTML --> CSE
    CSE --> JS
    JS --> FAV
    JS -. lazy load .-> Lazy
    RJS --> WK
    WK --> PUB
    SW -. caches same-origin files .- HTML
```

| Piece | Runs where | Owned by us | Needed for |
|---|---|---|---|
| App files (`index.html`, `style.css`, `script.js`, …) | Browser | ✅ | Everything |
| Google Programmable Search (CSE) | Google | ❌ | Finding news |
| Reader files (`reader/`, `vendor/`) | Browser | ✅ (vendor unmodified) | Reader view |
| Reader relay (`worker/`) | Cloudflare edge | ✅ | Reader view |
| Publisher sites | Their servers | ❌ | Article content |

---

## 3. Components

### 3.1 `index.html`: the app shell

| Region | Element | Notes |
|---|---|---|
| Top bar | `.logo`, `#myBtnn` (menu), `#myBtn` (back to top), `#rvBtn` (reader toggle, injected by JS), `#ptBtn` (theme) | Fixed, gradient background. |
| Ribbon | `.ribbon` accordion | "Live News ☕ 100% Ads‑free WebApp". |
| Search | `<div class="gcse-search">` | Google renders the search box, source tabs and results here. On the main page the source tabs are folded into **[All results] [Choose source ▾]** by `tkSyncSourcePicker()` (see below). |
| Skeleton | `#tkSkeleton` | Placeholder cards until the first results arrive. |
| Bottom dock | `.tk-dock`, built by `script.js` from the share widget, `<nav class="power">`, `.tk-tags-toggle` and `#clockDisplay` | One row: **[share] [topic pills] [+] [live time]**. The pill bar is absolutely placed in the gap between the buttons, and the **+** opens it as a panel above the whole row (the button becomes **×**). The clock shows time over date. Main page only. |
| Bottom tabs | `<nav class="header">` | Tamil · Tech · Cinema · World · Market. |
| Side menus | `#tkMenu` (☰, left) and `#tkAbout` (ⓘ, right), built by `script.js` (`TK_UNIFIED_MENU`, `tkMakeDrawer`) | Left: ads-free ribbon, quick actions (dark mode, reader mode, Live on X, donate), Facebook, Fork / Blog. Right: About TeaKadai. Replace `#mySidenav` on the home and search pages. |
| Old side menu | `#mySidenav` → `<iframe src="/sidenav.html">` | Still used by the older pages (no theme button). An iframe, not `<embed>`, so it works in every browser. |

The inline `<head>` script does three things before anything renders:

1. Applies the saved or OS theme (no white flash).
2. Sets a default query (`tamilnadu`) if the URL has none.
3. Defines `window.__gcse` callbacks (`ready`, `starting`, `rendered`). These are the hooks for the skeleton, the loading dim and the rich cards.

### 3.2 `script.js`: behaviour

| Area | Key functions | Purpose |
|---|---|---|
| Theme | `applyTheme`, `toggleDarkMode` | Circular View-Transition reveal; syncs tabs and the side menu via the `storage` event. |
| Navigation | `openNav`, `closeNav`, `setActiveTab`, `topFunction` | Side menu (opens `#tkMenu` when it exists, else the old iframe menu), tabs, scroll to top. |
| Topic bar / dock | overflow detection + `setOpen()`; dock assembly on `DOMContentLoaded` | Shows the **+** button only when pills overflow; it rotates into **×** while open. The panel closes on a pill tap, an outside tap or Esc. |
| Active chip | `syncChipsToQuery` | Rings and centres the chip that matches the current query. |
| Skeleton | `tkShowSkeleton`, `tkHideSkeleton` | With a 10 s safety timeout. |
| Rich cards | `tkEnrichResults`, `tkEnrichCard` | See [§5](#5-flow-rich-result-cards). |
| Source dropdown | `tkSyncSourcePicker` | Keeps Google's first tab (All results) and hides the rest behind a custom dropdown (`tkBuildSourcePicker`: a pill button and a popover `listbox` with initial badges, keyboard support, fixed-positioned so nothing clips it); choosing an option clicks Google's own hidden tab. A `MutationObserver` re-syncs when Google swaps tabs or resets their classes; the sync only writes when something differs, so it never loops. |
| Load more | `tkSyncLoadMore`, `tkLoadMore` | Hides Google's pager (`html.tk-has-loadmore`) and shows one button after `.gsc-control-cse`. A tap moves the current cards into a holder (`.tk-more-prev`, `display: contents`) and clicks Google's next page: a numbered page on desktop, **Next** or the next arrow on phones. After each render the holder goes back to the top of the results; a new query, source or page 1 clears it. |
| Tab refresh | document click handler, `tkRefreshTab` | The open bottom tab: scrolled down → back to top; at the top → `execute()` the tab's query again. |
| Reader hooks | `tkReaderEndpoint`, `tkLoadReader`, click interceptor | See [§6](#6-flow-reader-view). |
| Reader toggle | `tkSyncReaderToggle`, `tkToast` | Header switch + confirmation toast. |

### 3.3 `reader/`: the reader sheet

`reader.js` exposes one global, `window.TKReader = { open(url, opts), close() }`, and builds its DOM on first use:

```text
┌──────────────────────────────────────────────┐
│ ←  📄 site.com                 A−  A+  ↗      │  top bar + reading-progress line
├──────────────────────────────────────────────┤
│  [ Publication ]                              │  kicker
│  Full headline, balanced over lines           │  title
│  Author · 1 Jan 2027 · 3 min read             │  byline
│  ───────────────────────────────              │
│  Clean article text, images, captions …       │  sanitised content
│                                               │
│        [ ↗ Read on Publication ]              │  footer call-to-action
│  Reader view by TeaKadai · Article © …        │  attribution
└──────────────────────────────────────────────┘
```

### 3.4 `worker/reader-relay.js`: the relay

A single `fetch` handler. It fetches article HTML so the browser can read it, because browsers block reading other sites' pages (CORS). The guard rails are in [§9](#9-security-model).

---

## 4. Flow: loading news

Every way of choosing news (tabs, topic chips, source filters, the search box) ends up as a change to the **URL hash**. Google's search widget owns the rest.

```mermaid
sequenceDiagram
    autonumber
    actor U as Reader
    participant A as index.html / script.js
    participant G as Google CSE widget
    U->>A: Tap the Cinema tab or the Cricket chip
    A->>A: Set URL hash to gsc.q=cricket, sorted by date
    A->>A: syncChipsToQuery rings the active chip
    G->>G: Reads hash, fetches results
    G->>A: starting callback dims old results
    G->>A: ready callback stores result metadata
    G->>A: rendered callback hides skeleton, builds rich cards
```

Results are always sorted by **date** (`gsc.sort=date`), so the newest stories come first.

---

## 5. Flow: rich result cards

Google's default card shows a truncated title, a green URL and a snippet that starts with "7 hours ago ...". Google also returns each page's **metadata**, which `script.js` uses to build a clearer card.

```mermaid
flowchart LR
    R[CSE result object] --> M{richSnippet.metatags}
    M -- ogSiteName / applicationName --> S[Publication name]
    M -- ogTitle / twitterTitle --> T[Full headline]
    M -- ogDescription / twitterDescription --> D[Summary]
    M -- author --> B[Byline]
    R -- "contentNoFormatting prefix<br/>'7 hours ago …'" --> W[Time + NEW badge]
    R -- link host --> F[Favicon]
```

| Card part | Source (first that exists) | Fallback |
|---|---|---|
| **Favicon** | `google.com/s2/favicons?domain=<host>` | Hidden if it fails to load. |
| **Publication** | `ogSiteName` → `applicationName` | Domain, tidied: `business-standard` → "Business Standard". |
| **Time** | Google's "N hours ago" snippet prefix → `articlePublishedTime` | Omitted. |
| **NEW badge** | Time under about 1 hour | Omitted. |
| **Headline** | `ogTitle` → `twitterTitle`, if it's at least as long as Google's cut-off title | Google's title. |
| **Summary** | `ogDescription` → `twitterDescription` (over 40 characters) | Google's snippet minus the date prefix. |
| **Byline** | `author` | Omitted if it's a URL, an @handle, or just the publication name again. |
| **Reader badge** | Shown while reader view is on | Hidden otherwise. |

**Safety net:** each card is enriched inside its own `try/catch`. A card with an error or no metadata simply stays as Google rendered it. All text is set with `textContent`, never as HTML. Turn the whole feature off with `TK_RICH_RESULTS = false`.

**Hook-up in `index.html`:**

```js
ready:    function (name, q, promos, results) { window.tkCseResults = results || []; },
rendered: function (name, q, promoElts, resultElts) {
  /* … */ if (window.tkEnrichResults) tkEnrichResults(resultElts);
}
```

---

## 6. Flow: reader view

### 6.1 Decision: reader or normal link?

```mermaid
flowchart TD
    C[Tap on a result title or thumbnail] --> E{Reader endpoint set?<br/>TK_READER_ENDPOINT or<br/>localStorage tk-reader-endpoint}
    E -- no --> N[Normal link: publisher site]
    E -- yes --> O{User turned it off?<br/>tk-reader = off}
    O -- yes --> N
    O -- no --> K{Modifier key / middle click?}
    K -- yes --> N
    K -- no --> X{Social or video site?<br/>x.com, youtube, instagram …}
    X -- yes --> N
    X -- no --> L[Load reader files once] --> RV[Open reader sheet]
    L -- files failed to load --> N
```

The click handler runs in the **capture phase**, before Google's own click tracking. It reads the real article URL from `data-ctorig` (Google swaps the visible `href` for a tracking URL).

### 6.2 Fetch → extract → sanitise → render

```mermaid
sequenceDiagram
    autonumber
    participant R as reader.js
    participant W as Worker relay
    participant P as Publisher
    R->>R: Show sheet and skeleton, pushState so back closes it
    R->>W: GET ?url=ARTICLE_URL, Origin news.gravitynull.in
    W->>W: Check origin, URL and port
    W->>P: GET article, manual redirects, each hop re-checked
    P-->>W: HTML
    W-->>R: 200 text/plain + X-Final-URL
    R->>R: DOMParser makes an inert document, no scripts run
    R->>R: Add base href so relative links and images resolve
    R->>R: Readability → title, byline, siteName, content
    R->>R: DOMPurify strips scripts, iframes, forms, styles, handlers
    R->>R: Render article with lazy, no-referrer images
```

### 6.3 Behaviour details

| Behaviour | Implementation |
|---|---|
| Back button closes reader | `history.pushState` on open; `popstate` closes it. The search hash is untouched. |
| Esc closes | `keydown` on the sheet. |
| Text size | 5 steps (15–21 px), stored in `tk-reader-size`. |
| Reading progress | 2 px brand bar, `scaleX` follows the scroll position. |
| Dark mode | Inherits `style.css` tokens; images dimmed slightly. |
| Focus | The sheet takes focus on open; focus returns to the tapped card on close. |
| Timeout | 15 s in the browser (10 s in the Worker). |
| Failure | "Reader view isn't available…" + **Open on ‹site›** button. |
| Page underneath | Scroll locked; share button hidden. |

---

## 7. Theming & design system

All colours, shadows and sizes are **CSS custom properties** in `:root`, overridden under `[data-theme="dark"]`. Components only use tokens, so dark mode and future re-theming happen in one place.

### 7.1 Tokens

| Group | Tokens |
|---|---|
| Surfaces | `--bg`, `--surface`, `--surface-2`, `--border`, `--border-strong` |
| Text | `--text`, `--muted`, `--url` |
| Brand | `--color-primary`, `--color-primary-d`, `--brand-grad`, `--header-grad`, `--ribbon-grad` |
| Chip colours | `--color-danger`, `--color-success`, `--color-warning`, `--color-purple` (+ `-d` variants) |
| Layout | `--header-h` 52px, `--tabbar-h` 58px, `--tags-h` 42px, `--content-max` 720px, `--thumb-w`/`--thumb-h` result thumbnails (128×96, 160×120 from 600px) |
| Shape | `--radius-sm` 8px, `--radius-md` 14px, `--radius-pill` |
| Motion | `--ease`, `--ease-spring`, `--transition` |

### 7.2 Elevation scale

Each level pairs a tight "contact" shadow with a soft ambient one, tinted navy. On dark, a 1 px top highlight does most of the work, because shadows barely show on dark backgrounds.

| Token | Used for |
|---|---|
| `--shadow-xs` | Source filters, thumbnails, small buttons |
| `--shadow-sm` | Result cards (rest), skeleton cards |
| `--shadow-md` | Search box (rest), ribbon |
| `--shadow-lg` | Card hover, topic bar, share button, toast |
| `--shadow-xl` | Side menu, info panel, open topic panel |
| `--shadow-brand` | Gradient buttons: install, active filter, current page, open topic button (×) |
| `--ring` | Keyboard focus around cards and the search box |

Coloured chips cast a shadow in **their own hue** through a per-chip `--chip-c` variable.

### 7.3 Theme switching

1. **Before paint:** an inline script sets `data-theme` from `tk-theme` or `prefers-color-scheme`.
2. **Toggle:** `document.startViewTransition` with a circular `clip-path` reveal from the button. The fallback is a short colour cross-fade. Both honour `prefers-reduced-motion`.
3. **Sync:** the `storage` event updates other tabs and the side-menu iframe. A `matchMedia` listener follows the OS until the user makes a choice.

---

## 8. Service worker & offline

`offline.js` (cache `teakadai-v2`):

| Request | Strategy |
|---|---|
| Same-origin GET | **Network first**; a successful response updates the cache. |
| Offline | Cached copy; navigation falls back to `/lite.html`. |
| Cross-origin (Google, relay, fonts, images) | **Not touched**: never cached by us. |

Precached: `/`, `/index.html`, `/style.css`, `/script.js`, `/manifest.json`, icons, `/lite.html`.

> Bump `CACHE_NAME` when you need every client to drop old cached files.

---

## 9. Security model

### 9.1 Reader relay guard rails (`worker/reader-relay.js`)

| Threat | Guard |
|---|---|
| Other websites using our relay | CORS + exact-match `Origin` check against `ALLOWED_ORIGINS`; everything else gets **403**. Direct visits (no `Origin`) are refused too. |
| Fetching internal or odd targets (SSRF) | Only `http(s)`, default ports, a real domain name; **no IP literals, `localhost`, `.local/.internal/.lan/.home/.arpa`**, no `user:pass@`. |
| Redirect tricks | `redirect: 'manual'`, at most 5 hops, **every hop re-checked**. |
| Huge or slow pages | 3 MB cap (streamed), 10 s timeout. |
| Non-pages | Only HTML content types (else **415**). |
| Relay response rendered as a page | Sent as `text/plain` + `X-Content-Type-Options: nosniff` + `Content-Security-Policy: default-src 'none'; sandbox`. |
| Cookies / identity leakage | No cookies forwarded either way; honest `User-Agent`. |
| Storing content | `Cache-Control: private, no-store`; nothing is kept. |

### 9.2 In the browser

| Threat | Guard |
|---|---|
| Publisher scripts running | HTML is parsed with `DOMParser` (inert: scripts never run, nothing loads). |
| Malicious markup in articles | **DOMPurify** removes `script`, `style`, `iframe`, `form`, `object`, `embed`, `svg`, media, event handlers, `style`/`class`/`id` and data attributes. |
| Links hijacking the app | All article links get `target="_blank" rel="noopener noreferrer nofollow"`. |
| Image hot-link blocks / referrer leaks | Images get `referrerpolicy="no-referrer"` and `loading="lazy"`. |
| Text injection in cards | Metadata is written with `textContent` only. |

---

## 10. Performance budget

| Asset | When it loads | Approx. size |
|---|---|---|
| `index.html` + `style.css` + `script.js` | Every visit | ~94 KB uncompressed |
| Google CSE | Every visit | Google-hosted |
| `vendor/Readability.js` | First reader open | 90 KB (~25 KB gzip) |
| `vendor/purify.min.js` | First reader open | 34 KB (~13 KB gzip) |
| `reader/reader.js` + `.css` | First reader open | ~18 KB |
| Relay round trip | Each article | ~0.2–1 s typical |

---

## 11. Browser storage reference

All in `localStorage`; nothing is sent to a server.

| Key | Values | Set by |
|---|---|---|
| `tk-theme` | `dark` · `light` | Theme button |
| `tk-reader` | `on` · `off` | Reader toggle in the header |
| `tk-reader-endpoint` | relay URL | Developer / tester (DevTools console) |
| `tk-reader-size` | `0`–`4` | Reader A− / A+ |

---

## 12. Older pages

Pages such as `home/`, `news/`, `election/`, `search/`, `frame/`, `about.html` and `lite.html` predate the current `index.html`. They share `style.css` and `script.js`, so they get the theme, dark mode and shadow styles, and each carries the same pre-paint theme snippet.

| Feature | Main page (`index.html`) | Older pages |
|---|---|---|
| Rich cards | ✅ | ❌: needs the `ready`/`rendered` hooks that only `index.html` defines |
| Reader view on result tap | ✅ | ✅ once an endpoint is set (the click handler lives in `script.js`) |
| Reader toggle in header | ✅ | ❌: needs the `#darkModeIcon` theme button | `amp/` is excluded because AMP forbids custom inline scripts.
