/* ================================================================
   TeaKadai – GravityNull  |  script.js  (UI polish, Dec 2026)
   ================================================================ */

/* ---------- Service Worker Registration ---------- */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/offline.js')
      .then(reg => {
        reg.onupdatefound = () => {
          const sw = reg.installing;
          if (!sw) return;
          sw.onstatechange = function () {
            if (this.state === 'installed' && navigator.serviceWorker.controller) {
              // New SW available – send skip-waiting message
              sw.postMessage({ type: 'SKIP_WAITING' });
            }
          };
        };
      })
      .catch(err => console.warn('[SW] registration failed:', err));
  });
}

/* ---------- Dark Mode Toggle ---------- */
const DARK_KEY = 'tk-theme';

const darkMQ = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

function savedTheme() {
  try { return localStorage.getItem(DARK_KEY); } catch (_) { return null; }
}

function applyTheme(dark) {
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  // Only the real toggle carries #darkModeIcon; on legacy pages #ptBtn is a search button
  const icon = document.getElementById('darkModeIcon');
  const btn  = icon && icon.closest('button');
  if (btn) {
    btn.setAttribute('aria-pressed', String(dark));
    btn.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
  }
  if (icon) icon.textContent = dark ? 'light_mode' : 'dark_mode';
  // Switch in the settings panel (when it exists)
  const sw = document.getElementById('tkSetDark');
  if (sw) sw.setAttribute('aria-checked', String(dark));
  // Browser / status-bar colour follows the header
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta && document.head) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  if (meta) meta.setAttribute('content', dark ? '#5c0f12' : '#d32f2f');
}

// origin (optional): the element that was clicked; the circular reveal starts there
function toggleDarkMode(origin) {
  const next = document.documentElement.getAttribute('data-theme') !== 'dark';
  try { localStorage.setItem(DARK_KEY, next ? 'dark' : 'light'); } catch (_) {}

  const icon = document.getElementById('darkModeIcon');
  const headerBtn = icon && icon.closest('button');
  const btn = (origin && origin.nodeType === 1) ? origin : headerBtn;
  if (btn && btn === headerBtn) { btn.classList.remove('tk-spin'); void btn.offsetWidth; btn.classList.add('tk-spin'); }

  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { applyTheme(next); return; }

  // Circular reveal from the toggle where View Transitions exist
  if (document.startViewTransition) {
    const r = btn ? btn.getBoundingClientRect() : { left: innerWidth, top: 0, width: 0, height: 0 };
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    let applied = false;
    const vt = document.startViewTransition(() => { applied = true; applyTheme(next); });
    // Safety net: if the browser stalls the transition (seen with the side
    // menu open), switch the theme anyway instead of leaving it unchanged
    setTimeout(() => {
      if (applied) return;
      try { vt.skipTransition(); } catch (_) {}
      applyTheme(next);
    }, 600);
    vt.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 480, easing: 'cubic-bezier(.2,.7,.2,1)', pseudoElement: '::view-transition-new(root)' }
      );
    }).catch(() => {});
    return;
  }

  // Fallback: briefly transition colours everywhere
  const root = document.documentElement;
  root.classList.add('tk-theme-anim');
  applyTheme(next);
  clearTimeout(toggleDarkMode._t);
  toggleDarkMode._t = setTimeout(() => root.classList.remove('tk-theme-anim'), 400);
}

// Restore saved preference (or honour OS preference)
(function () {
  const saved = savedTheme();
  applyTheme(saved ? saved === 'dark' : !!(darkMQ && darkMQ.matches));
})();

// Follow the OS theme live until the user picks one explicitly
if (darkMQ) {
  const onOSChange = e => { if (!savedTheme()) applyTheme(e.matches); };
  if (darkMQ.addEventListener) darkMQ.addEventListener('change', onOSChange);
  else if (darkMQ.addListener) darkMQ.addListener(onOSChange);
}

// Keep other open tabs (and the embedded side menu) in sync
window.addEventListener('storage', e => {
  if (e.key === DARK_KEY) applyTheme(e.newValue ? e.newValue === 'dark' : !!(darkMQ && darkMQ.matches));
});

// Sync the toggle icon once the DOM exists (theme may already be set by an inline head script)
document.addEventListener('DOMContentLoaded', () => {
  applyTheme(document.documentElement.getAttribute('data-theme') === 'dark');
});

/* ---------- PWA Install Prompt ---------- */
let deferredPrompt = null;

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredPrompt = e;
  showInstallButton();
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  const btn = document.querySelector('#pwa-install');
  if (btn) btn.style.display = 'none';
});

function showInstallButton() {
  const btn = document.querySelector('#pwa-install');
  if (!btn || !deferredPrompt) return;
  btn.style.display = 'inline-flex';
  btn.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    btn.style.display = 'none';
  }, { once: true });
}

/* ---------- Scroll: progress bar + back-to-top visibility ---------- */
let scrollTicking = false;
window.addEventListener('scroll', () => {
  if (scrollTicking) return;
  scrollTicking = true;
  requestAnimationFrame(() => { onScroll(); scrollTicking = false; });
}, { passive: true });

function onScroll() {
  const winScroll = document.body.scrollTop || document.documentElement.scrollTop;
  const height = document.documentElement.scrollHeight - document.documentElement.clientHeight;
  const bar = document.getElementById('myBar');
  if (bar) bar.style.width = height > 0 ? ((winScroll / height) * 100) + '%' : '0%';

  // Back-to-top button only appears once scrolled; a Home link (inside <a>) stays visible
  const topBtn = document.getElementById('myBtn');
  if (topBtn && !topBtn.closest('a')) topBtn.style.display = winScroll > 200 ? 'flex' : 'none';
}
document.addEventListener('DOMContentLoaded', onScroll);

/* ---------- Scroll to top ---------- */
function topFunction() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------- Snackbar / Toast ---------- */
function showSnackbar() {
  var x = document.getElementById("snackbar");
  if (!x) return;
  x.className = "show";
  setTimeout(function(){ x.className = x.className.replace("show", ""); }, 1000);
}

/* ---------- Tab Navigation ---------- */
function setActiveTab(elmnt, color) {
  const links = document.getElementsByClassName('tablink');
  for (let i = 0; i < links.length; i++) {
    links[i].classList.remove('active');
    links[i].removeAttribute('aria-current');
    links[i].style.backgroundColor = '';
  }
  if (!elmnt) return;
  elmnt.classList.add('active');
  elmnt.setAttribute('aria-current', 'page');
  if (color) elmnt.style.setProperty('--tab-color', color);
}

// Legacy pages: one .tabcontent block per tab
function openPage(pageName, elmnt, color) {
  const tabs = document.getElementsByClassName('tabcontent');
  for (let i = 0; i < tabs.length; i++) tabs[i].style.display = 'none';
  const page = document.getElementById(pageName);
  if (page) page.style.display = 'block';
  setActiveTab(elmnt, color);
}

// Current CSE query from the URL hash (#gsc.q=...)
function currentQuery() {
  const m = /[#&]gsc\.q=([^&]*)/.exec(location.hash);
  if (!m) return '';
  let q = m[1];
  try { q = decodeURIComponent(q.replace(/\+/g, ' ')); } catch (_) {}
  return q.trim().toLowerCase();
}

// Pages whose tabs carry data-q share one CSE widget: highlight the tab for the current query
function syncTabsToQuery() {
  const tabs = document.querySelectorAll('.tablink[data-q]');
  if (!tabs.length) return false;
  const q = currentQuery();
  let match = null;
  tabs.forEach(t => { if (t.dataset.q.toLowerCase() === q) match = t; });
  setActiveTab(match, match && match.dataset.color);
  return true;
}
window.addEventListener('hashchange', syncTabsToQuery);

// Mark the topic chip for the current query and scroll it into view
function syncChipsToQuery() {
  const q = currentQuery();
  document.querySelectorAll('.chip-row a, .power a').forEach(a => {
    const m = /[#&]gsc\.q=([^&]*)/.exec(a.getAttribute('href') || '');
    let cq = m ? m[1] : null;
    if (cq) { try { cq = decodeURIComponent(cq.replace(/\+/g, ' ')); } catch (_) {} cq = cq.trim().toLowerCase(); }
    const on = !!q && cq === q;
    if (on) {
      a.setAttribute('aria-current', 'true');
      const row = a.parentElement;
      if (row && row.scrollWidth > row.clientWidth) {
        const ar = a.getBoundingClientRect(), rr = row.getBoundingClientRect();
        row.scrollTo({ left: row.scrollLeft + (ar.left - rr.left) - (row.clientWidth - ar.width) / 2, behavior: 'smooth' });
      }
    } else {
      a.removeAttribute('aria-current');
    }
  });
}
window.addEventListener('hashchange', syncChipsToQuery);
document.addEventListener('DOMContentLoaded', syncChipsToQuery);

/* ---------- Topic bar: arrow button expands it to show every pill ---------- */
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.power').forEach((bar, i) => {
    if (!bar.querySelector('a')) return;
    if (!bar.id) bar.id = 'tkTopics' + (i || '');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tk-tags-toggle';
    btn.setAttribute('aria-controls', bar.id);
    btn.innerHTML = '<i class="material-icons" aria-hidden="true">add</i>';
    bar.after(btn); // sits beside the bar as its own floating button

    // Only offer the arrow when the pills don't all fit on one line
    const updateOverflow = () => {
      if (bar.classList.contains('is-open')) return;
      bar.classList.remove('has-overflow');
      bar.classList.toggle('has-overflow', bar.scrollWidth > bar.clientWidth + 1);
    };

    const setOpen = open => {
      bar.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', open ? 'Collapse topics' : 'Show all topics');
      btn.title = open ? 'Collapse' : 'All topics';
      if (open) {
        bar.scrollTop = 0;
      } else {
        updateOverflow();
        syncChipsToQuery(); // bring the selected pill back into view
      }
    };
    setOpen(false);

    btn.addEventListener('click', e => {
      e.stopPropagation();
      setOpen(!bar.classList.contains('is-open'));
    });
    // Picking a pill closes the panel
    bar.addEventListener('click', e => { if (e.target.closest('a')) setOpen(false); });
    // So does tapping elsewhere or pressing Esc
    document.addEventListener('click', e => {
      if (bar.classList.contains('is-open') && !bar.contains(e.target)) setOpen(false);
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && bar.classList.contains('is-open')) { setOpen(false); btn.focus(); }
    });

    window.addEventListener('resize', updateOverflow, { passive: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(updateOverflow);
  });
});

document.addEventListener('DOMContentLoaded', () => {
  if (syncTabsToQuery()) return;
  const def = document.getElementById('defaultOpen');
  if (def) def.click();
});

/* ---------- Side Navigation ---------- */
function openNav() {
  if (window.tkMenu) { window.tkMenu.open(); return; }
  const nav = document.getElementById('mySidenav');
  if (!nav) return;
  nav.style.width = '355px';
  document.body.classList.add('nav-open');
}
function closeNav() {
  if (window.tkMenu) { window.tkMenu.close(); return; }
  const nav = document.getElementById('mySidenav');
  if (nav) nav.style.width = '0';
  document.body.classList.remove('nav-open');
}
// Tap outside the drawer or press Esc to close it
document.addEventListener('click', e => {
  if (!document.body.classList.contains('nav-open')) return;
  if (e.target.closest('#mySidenav, #myBtnn')) return;
  closeNav();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeNav(); });

/* ---------- Info Panel Toggle ---------- */
(function () {
  const chatBtns = document.getElementsByClassName('chat');
  for (let i = 0; i < chatBtns.length; i++) {
    chatBtns[i].addEventListener('click', function () {
      const panel = this.nextElementSibling;
      if (!panel) return;
      const isOpen = panel.style.display === 'block';
      panel.style.display = isOpen ? 'none' : 'block';
      this.setAttribute('aria-expanded', String(!isOpen));
    });
  }
})();

/* ---------- Ribbon / Accordion ---------- */
(function () {
  const accordions = document.getElementsByClassName('accordion');
  for (let i = 0; i < accordions.length; i++) {
    accordions[i].addEventListener('click', function () {
      const panel = this.nextElementSibling;
      if (!panel) return;
      if (panel.style.maxHeight) {
        // Open by default ('none'): fix the height first so closing animates
        if (panel.style.maxHeight === 'none') { panel.style.maxHeight = panel.scrollHeight + 'px'; void panel.offsetHeight; }
        panel.style.maxHeight = null;
        this.setAttribute('aria-expanded', 'false');
      } else {
        panel.style.maxHeight = panel.scrollHeight + 'px';
        this.setAttribute('aria-expanded', 'true');
      }
    });
  }
})();

/* ---------- Live Clock ---------- */
const DAYS   = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

function updateClock() {
  const d = new Date();
  let h = d.getHours();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  const m = String(d.getMinutes()).padStart(2, '0');
  const s = String(d.getSeconds()).padStart(2, '0');
  const text = `${h}:${m}:${s} ${ampm} · ${MONTHS[d.getMonth()]} ${d.getDate()}`;

  ['clockbox', 'clockDisplay'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.closest('.tk-dock')) {
      // Compact two-line form inside the bottom dock: time over date
      el.innerHTML = '<b>' + h + ':' + m + ':' + s + ' ' + ampm + '</b><span>' + MONTHS[d.getMonth()] + ' ' + d.getDate() + '</span>';
    } else {
      el.textContent = text;
    }
  });
}

updateClock();
setInterval(updateClock, 1000);

/* ---------- Search results: loading skeleton ---------- */
// Called from the window.__gcse callbacks defined inline on search pages
function tkShowSkeleton() {
  const sk = document.getElementById('tkSkeleton');
  if (sk) sk.hidden = false;
}
function tkHideSkeleton() {
  const sk = document.getElementById('tkSkeleton');
  if (sk) sk.hidden = true;
}
// Never leave the skeleton up if CSE is blocked or slow
setTimeout(tkHideSkeleton, 10000);

/* ---------- Reader view (feature-flagged) ---------- */
// ROLLBACK SWITCH: leave TK_READER_ENDPOINT empty and news links open on the
// publisher's site exactly as before. Set it to the reader relay's URL
// (worker/reader-relay.js) to turn reader view on for everyone.
// For testing on one device only, run in the browser console:
//   localStorage.setItem('tk-reader-endpoint', 'https://<relay-url>/')
// and localStorage.setItem('tk-reader', 'off') turns it off on that device.
const TK_READER_ENDPOINT = 'https://teakadai-reader.teakadai.workers.dev/';

// Sites whose pages can't be read this way (apps, video, social)
const TK_READER_SKIP = /(^|\.)(x\.com|twitter\.com|youtube\.com|youtu\.be|instagram\.com|facebook\.com|fb\.watch|threads\.net|t\.me|whatsapp\.com)$/i;

function tkReaderEndpoint() {
  try {
    if (localStorage.getItem('tk-reader') === 'off') return '';
    return localStorage.getItem('tk-reader-endpoint') || TK_READER_ENDPOINT;
  } catch (e) { return TK_READER_ENDPOINT; }
}

let tkReaderLoading = null;
function tkLoadReader() {
  if (tkReaderLoading) return tkReaderLoading;
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = '/reader/reader.css';
  document.head.appendChild(css);
  const add = src => new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error('load failed: ' + src));
    document.head.appendChild(s);
  });
  tkReaderLoading = Promise.all([add('/vendor/purify.min.js'), add('/vendor/Readability.js')])
    .then(() => add('/reader/reader.js'))
    .catch(err => { tkReaderLoading = null; throw err; });
  return tkReaderLoading;
}

// Capture phase: runs before Google's own result-click handlers
document.addEventListener('click', e => {
  const endpoint = tkReaderEndpoint();
  if (!endpoint) return;
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest && e.target.closest('.gsc-webResult a.gs-title, .gsc-webResult a.gs-image');
  if (!a) return;
  const url = a.getAttribute('data-ctorig') || a.href;
  let host;
  try { host = new URL(url).hostname; } catch (err) { return; }
  if (!/^https?:/i.test(url) || TK_READER_SKIP.test(host)) return;

  e.preventDefault();
  e.stopImmediatePropagation();
  const title = (a.closest('.gsc-webResult').querySelector('a.gs-title') || a).textContent.trim();
  tkLoadReader()
    .then(() => window.TKReader.open(url, { endpoint, title }))
    // Reader code couldn't load (offline, blocked): open the article the normal way
    .catch(() => window.open(url, '_blank', 'noopener'));
}, true);

/* ---------- Reader view: header toggle ---------- */
// Shown only when a relay is configured (so with the switch empty nothing
// changes). Sits just left of the dark-mode button.
function tkReaderOn() { return !!tkReaderEndpoint(); }

function tkToast(msg) {
  let t = document.querySelector('.tk-toast');
  if (!t) {
    t = document.createElement('div');
    t.className = 'tk-toast';
    t.setAttribute('role', 'status');
    t.setAttribute('aria-live', 'polite');
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(tkToast._t);
  tkToast._t = setTimeout(() => t.classList.remove('show'), 2200);
}

function tkSyncReaderToggle() {
  const on = tkReaderOn();
  document.documentElement.classList.toggle('tk-reader-on', on);
  const sw = document.getElementById('tkSetReader');
  if (sw) sw.setAttribute('aria-checked', String(on));
  const btn = document.getElementById('rvBtn');
  if (!btn) return;
  btn.setAttribute('aria-pressed', String(on));
  btn.title = on ? 'Reader view is on: news opens ad-free here' : 'Reader view is off: news opens on the publisher’s site';
}

// A relay is set up (site-wide switch or a per-device override)
function tkReaderConfigured() {
  try { return !!(localStorage.getItem('tk-reader-endpoint') || TK_READER_ENDPOINT); } catch (e) { return !!TK_READER_ENDPOINT; }
}

function tkToggleReader() {
  const turnOn = !tkReaderOn();
  try { localStorage.setItem('tk-reader', turnOn ? 'on' : 'off'); } catch (e) {}
  tkSyncReaderToggle();
  tkToast(turnOn ? 'Reader view on · news opens ad-free in TeaKadai' : 'Reader view off · news opens on the publisher’s site');
}

document.addEventListener('DOMContentLoaded', () => {
  const themeBtn = document.getElementById('darkModeIcon') && document.getElementById('darkModeIcon').closest('button');
  // With the combined side menu on, reader view is switched from there instead
  if (themeBtn && tkReaderConfigured() && !TK_UNIFIED_MENU) {
    const btn = document.createElement('button');
    btn.id = 'rvBtn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Reader view');
    btn.innerHTML = '<i class="material-icons" aria-hidden="true">chrome_reader_mode</i>';
    btn.addEventListener('click', tkToggleReader);
    themeBtn.before(btn);
    document.body.classList.add('has-reader-toggle');
  }
  tkSyncReaderToggle();
});

/* ---------- Side menus: ☰ drawer (left) + About drawer (right) ---------- */
// ☰ opens the main drawer: the ads-free ribbon, quick actions (dark mode,
// reader mode, Live on X, donate), Facebook and Fork / Blog. The ⓘ button in
// the top-right corner opens the About TeaKadai drawer. Both replace the old
// iframe side menu (sidenav.html) on pages that have the theme button;
// older pages keep sidenav.html.
// ROLLBACK SWITCH: set TK_UNIFIED_MENU = false to bring back the old side
// menu and the separate dark-mode and reader buttons in the header.
const TK_UNIFIED_MENU = true;
// "Live on X": the curated news list
const TK_X_LIST_URL = 'https://x.com/i/lists/999254832232857600';
// Donation page. Empty shows "Soon"; paste the link here to turn it on.
const TK_DONATE_URL = '';
const TK_FACEBOOK_URL = 'https://www.facebook.com/gravitynull';
const TK_APP_VERSION = 'v020127';

const TK_X_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>';
const TK_LOGO = 'https://raw.githubusercontent.com/GravityNull/blog/refs/heads/master/assets/img/uploads/Gravitynull.png';

// A slide-in drawer: backdrop, Esc, focus kept inside, focus back to its button
function tkMakeDrawer(wrap, trigger) {
  const panel = wrap.querySelector('.tk-menu__panel');
  let closeTimer;
  function open() {
    clearTimeout(closeTimer);
    wrap.hidden = false;
    void wrap.offsetWidth; // start the slide-in from the closed position
    wrap.classList.add('is-open');
    document.documentElement.classList.add('tk-menu-open');
    trigger.setAttribute('aria-expanded', 'true');
    panel.focus();
  }
  function close() {
    if (wrap.hidden || !wrap.classList.contains('is-open')) return;
    wrap.classList.remove('is-open');
    if (!document.querySelector('.tk-menu.is-open')) document.documentElement.classList.remove('tk-menu-open');
    trigger.setAttribute('aria-expanded', 'false');
    closeTimer = setTimeout(() => { wrap.hidden = true; }, 320);
    trigger.focus();
  }
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', wrap.id);
  wrap.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) close();
    else if (e.target.closest('a[href]')) setTimeout(close, 150);
  });
  document.addEventListener('keydown', e => {
    if (!wrap.classList.contains('is-open')) return;
    if (e.key === 'Escape') { close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...panel.querySelectorAll('button, a[href], summary')].filter(el => el.offsetParent !== null);
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  return { open, close };
}

document.addEventListener('DOMContentLoaded', () => {
  if (!TK_UNIFIED_MENU) return;
  const themeBtn = document.getElementById('darkModeIcon') && document.getElementById('darkModeIcon').closest('button');
  const menuBtn = document.getElementById('myBtnn');
  if (!themeBtn || !menuBtn) return; // legacy pages: leave them alone

  const mi = name => '<i class="material-icons" aria-hidden="true">' + name + '</i>';
  const sw = '<span class="tk-switch" aria-hidden="true"></span>';
  const tile = o =>
    '<' + o.tag + ' class="tk-tile ' + (o.cls || '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + ' ' + (o.attrs || '') + '>' +
      '<span class="tk-tile__top"><span class="tk-tile__ico" style="--tone:' + o.tone + '">' + o.icon + '</span>' + o.end + '</span>' +
      '<b class="tk-tile__title">' + o.title + '</b>' +
      '<small class="tk-tile__sub"' + (o.subId ? ' id="' + o.subId + '"' : '') + '>' + o.sub + '</small>' +
    '</' + o.tag + '>';
  const card = (tone, icon, title, body) =>
    '<section class="tk-acard"><div class="tk-acard__head"><span class="tk-tile__ico" style="--tone:' + tone + '">' + mi(icon) + '</span>' +
    '<h3>' + title + '</h3></div><div class="tk-acard__body">' + body + '</div></section>';
  const feature = (icon, text) => '<li>' + mi(icon) + '<span>' + text + '</span></li>';

  /* ----- Left: the ☰ drawer ----- */
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  let tiles = tile({
    tag: 'button', id: 'tkSetDark', attrs: 'type="button" role="switch" aria-checked="' + dark + '"',
    icon: mi('dark_mode'), tone: '#5c6bc0', end: sw, title: 'Dark mode', sub: dark ? 'On' : 'Off', subId: 'tkSetDarkSub'
  });
  if (tkReaderConfigured()) {
    const on = tkReaderOn();
    tiles += tile({
      tag: 'button', id: 'tkSetReader', attrs: 'type="button" role="switch" aria-checked="' + on + '"',
      icon: mi('chrome_reader_mode'), tone: '#00897b', end: sw, title: 'Reader mode', sub: on ? 'On · ad-free articles' : 'Off', subId: 'tkSetReaderSub'
    });
  }
  tiles += tile({
    tag: 'a', cls: 'tk-tile--x', attrs: 'href="' + TK_X_LIST_URL + '" target="_blank" rel="noopener"',
    icon: TK_X_SVG, tone: '#0f1419', end: mi('north_east'), title: 'Live on X', sub: 'Curated news list'
  });
  tiles += TK_DONATE_URL
    ? tile({ tag: 'a', attrs: 'href="' + TK_DONATE_URL + '" target="_blank" rel="noopener"',
        icon: mi('favorite'), tone: '#e91e63', end: mi('north_east'), title: 'Support us', sub: 'Keep it ad-free' })
    : tile({ tag: 'div', cls: 'is-soon', attrs: 'aria-disabled="true"',
        icon: mi('favorite'), tone: '#e91e63', end: '<span class="tk-soon">Soon</span>', title: 'Support us', sub: 'Keep it ad-free' });

  const wrap = document.createElement('div');
  wrap.className = 'tk-menu';
  wrap.id = 'tkMenu';
  wrap.hidden = true;
  wrap.innerHTML =
    '<div class="tk-menu__backdrop" data-close></div>' +
    '<aside class="tk-menu__panel" role="dialog" aria-modal="true" aria-labelledby="tkMenuTitle" tabindex="-1">' +
      '<header class="tk-menu__head">' +
        '<img class="tk-menu__logo" src="' + TK_LOGO + '" alt="" width="42" height="42">' +
        '<span class="tk-menu__titles"><h2 id="tkMenuTitle">GravityNull Teakadai</h2></span>' +
        '<button type="button" class="tk-menu__close" data-close aria-label="Close menu">' + mi('close') + '</button>' +
      '</header>' +
      '<div class="tk-menu__body">' +
        '<p class="tk-menu__label">Quick actions</p>' +
        '<div class="tk-tiles">' + tiles + '</div>' +
        '<a class="tk-fb" href="' + TK_FACEBOOK_URL + '" target="_blank" rel="noopener">' +
          '<span class="tk-fb__ico" aria-hidden="true">f</span>' +
          '<span class="tk-fb__text"><b>GravityNull on Facebook</b><small>Follow for cartoons and updates</small></span>' +
          '<span class="tk-fb__btn">Follow</span>' +
        '</a>' +
      '</div>' +
      '<footer class="tk-menu__foot">' +
        '<div class="tk-menu__actions">' +
          '<a class="tk-pill tk-pill--red" href="https://github.com/gravitynull/teakadai/" target="_blank" rel="noopener">Fork this App</a>' +
          '<a class="tk-pill tk-pill--teal" href="https://gravitynull.in/" target="_blank" rel="noopener">Read our Blog</a>' +
        '</div>' +
        '<small>GravityNull TeaKadai · ' + TK_APP_VERSION + '</small>' +
      '</footer>' +
    '</aside>';
  document.body.appendChild(wrap);

  // The ads-free ribbon moves into the top of the drawer, open by default
  const ribbon = document.querySelector('body > .ribbon');
  if (ribbon) {
    wrap.querySelector('.tk-menu__body').prepend(ribbon);
    const acc = ribbon.querySelector('.accordion');
    const rp = ribbon.querySelector('.panel');
    if (acc && rp) { acc.setAttribute('aria-expanded', 'true'); rp.style.maxHeight = 'none'; }
    document.querySelectorAll('.content--ribbon').forEach(m => m.classList.remove('content--ribbon'));
  }

  /* ----- Right: the About TeaKadai drawer ----- */
  const aboutWrap = document.createElement('div');
  aboutWrap.className = 'tk-menu tk-menu--right';
  aboutWrap.id = 'tkAbout';
  aboutWrap.hidden = true;
  aboutWrap.innerHTML =
    '<div class="tk-menu__backdrop" data-close></div>' +
    '<aside class="tk-menu__panel" role="dialog" aria-modal="true" aria-labelledby="tkAboutTitle" tabindex="-1">' +
      '<header class="tk-menu__head">' +
        '<span class="tk-menu__badge">' + mi('info') + '</span>' +
        '<span class="tk-menu__titles"><h2 id="tkAboutTitle">About TeaKadai</h2><small>Flash News on the go</small></span>' +
        '<button type="button" class="tk-menu__close" data-close aria-label="Close About">' + mi('close') + '</button>' +
      '</header>' +
      '<div class="tk-menu__body">' +
        '<div class="tk-ahero">' +
          '<img src="' + TK_LOGO + '" alt="" width="64" height="64">' +
          '<b>GravityNull TeaKadai</b>' +
          '<span>A simple flash news web app, developed and maintained by <a href="https://fb.com/roobenk" target="_blank" rel="noopener">Rooban</a>.</span>' +
        '</div>' +
        card('#f44336', 'rocket_launch', 'Flash News on the go',
          '<p>Using this app you can find the all over Tamil flash news happening in and around <b>Tamilnadu</b>.</p>') +
        card('#35aee8', 'satellite_alt', 'Powered by Google’s CSE API',
          '<p>GravityNull fetches the flash news from the Google’s trusted Programmable Search Engine and official third-party API.</p>') +
        card('#ffb300', 'celebration', '7th Year Edition',
          '<p>Thank you for being part of our journey!</p>' +
          '<ul class="tk-features">' +
            feature('explore', 'Clutter-free navigation – experience all news in one single page') +
            feature('dark_mode', 'Brand new dark mode reader for a smoother experience') +
            feature('install_mobile', 'One-click PWA installation – just 1MB') +
            feature('shield', 'Simple and secure with Cloudflare’s fastest CDN') +
          '</ul>' +
          '<p class="tk-acard__note">And we’re still 100% ad-free ☕</p>') +
        card('#26a69a', 'code', 'Open source',
          '<p>We’re open: feel free to fork, customize and rebuild the way you love. All the build and code changes are backed up in our GitHub repository.</p>' +
          '<a class="tk-acard__link" href="https://github.com/GravityNull/teakadai" target="_blank" rel="noopener">' + mi('open_in_new') + 'View on GitHub</a>') +
      '</div>' +
      '<footer class="tk-menu__foot"><small>GravityNull TeaKadai · ' + TK_APP_VERSION + '</small></footer>' +
    '</aside>';
  document.body.appendChild(aboutWrap);

  // ⓘ button in the top-right corner of the header
  const aboutBtn = document.createElement('button');
  aboutBtn.id = 'abBtn';
  aboutBtn.type = 'button';
  aboutBtn.title = 'About TeaKadai';
  aboutBtn.setAttribute('aria-label', 'About TeaKadai');
  aboutBtn.innerHTML = mi('info_outline');
  themeBtn.after(aboutBtn);

  // The old iframe side menu is no longer needed on this page
  const oldNav = document.getElementById('mySidenav');
  if (oldNav) oldNav.remove();
  document.body.classList.add('has-menu');

  window.tkMenu = tkMakeDrawer(wrap, menuBtn);
  const aboutDrawer = tkMakeDrawer(aboutWrap, aboutBtn);
  aboutBtn.addEventListener('click', () => aboutDrawer.open());

  // Quick-action switches
  wrap.addEventListener('click', e => {
    const t = e.target.closest('.tk-tile');
    if (!t) return;
    if (t.id === 'tkSetDark') toggleDarkMode(t.querySelector('.tk-switch'));
    else if (t.id === 'tkSetReader') tkToggleReader();
  });
  // Keep the tile captions in step with the switches
  const syncSubs = () => {
    const d = document.getElementById('tkSetDark');
    const r = document.getElementById('tkSetReader');
    const ds = document.getElementById('tkSetDarkSub');
    const rs = document.getElementById('tkSetReaderSub');
    if (d && ds) ds.textContent = d.getAttribute('aria-checked') === 'true' ? 'On' : 'Off';
    if (r && rs) rs.textContent = r.getAttribute('aria-checked') === 'true' ? 'On · ad-free articles' : 'Off';
  };
  new MutationObserver(syncSubs).observe(wrap, { subtree: true, attributes: true, attributeFilter: ['aria-checked'] });
});

/* ---------- Rich result cards ---------- */
// Google CSE hands us each result's page metadata (og:site_name, full
// og:title, og:description, author). index.html stores it in the `ready`
// callback and calls tkEnrichResults from `rendered`. Any problem leaves
// Google's default card untouched.
const TK_RICH_RESULTS = true;

const TK_DATE_PREFIX = /^\s*((?:\d+\s+(?:second|minute|hour|day|week)s?\s+ago)|(?:[A-Z][a-z]{2}\s+\d{1,2},\s+\d{4}))\s*(?:\.\.\.|…)?\s*/;

function tkCleanSite(name, host) {
  const s = (name || '').trim();
  if (!s || /^https?:|\/|^@/.test(s) || s.length > 40) {
    const bare = host.replace(/^www\./, '').replace(/\.(com|in|net|org|co\.in|tv|news)$/i, '');
    // 'business-standard' -> 'Business Standard'; multi-part hosts stay as they are
    return bare.includes('.') ? bare : bare.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }
  return s;
}

function tkRelTime(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const mins = Math.round((Date.now() - d) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return mins + (mins === 1 ? ' minute ago' : ' minutes ago');
  const h = Math.round(mins / 60);
  if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago');
  const days = Math.round(h / 24);
  if (days < 7) return days + (days === 1 ? ' day ago' : ' days ago');
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function tkEnrichResults(resultElts) {
  try { tkSyncSourcePicker(); } catch (e) { /* keep Google's source tabs */ }
  try { tkRepickSource(); } catch (e) { /* stay on All results */ }
  try { tkSyncLoadMore(); } catch (e) { /* Google page numbers stay */ }
  try { tkTabRefreshed(); } catch (e) {}
  if (!TK_RICH_RESULTS) return;
  const data = window.tkCseResults || [];
  (resultElts || []).forEach((card, i) => {
    try { tkEnrichCard(card, data[i]); } catch (e) { /* keep Google's card */ }
  });
}

function tkEnrichCard(card, r) {
  if (!card || !r || card.querySelector('.tk-rich')) return;
  const meta = (r.richSnippet && r.richSnippet.metatags) || {};
  const titleA = card.querySelector('a.gs-title');
  const snippet = card.querySelector('.gs-snippet');
  let host = r.visibleUrl || '';
  try { host = new URL(titleA.getAttribute('data-ctorig') || titleA.href).hostname; } catch (e) {}
  if (!titleA || !host) return;

  // When: Google's "7 hours ago" prefix, else the page's own publish time
  const plain = r.contentNoFormatting || '';
  const m = TK_DATE_PREFIX.exec(plain);
  const when = m ? m[1] : tkRelTime(meta.articlePublishedTime || meta.ogArticlePublishedTime || meta.datePublished || meta.articleModifiedTime);
  const fresh = /^(?:\d+\s+(?:second|minute)s?\s+ago|just now)$/.test(when) || /^1 hour ago$/.test(when);

  // Source row: favicon · site name · time
  const row = document.createElement('div');
  row.className = 'tk-rich';
  const fav = document.createElement('img');
  fav.className = 'tk-rich__fav';
  fav.alt = '';
  fav.loading = 'lazy';
  fav.width = fav.height = 16;
  fav.src = 'https://www.google.com/s2/favicons?domain=' + encodeURIComponent(host) + '&sz=64';
  fav.onerror = () => fav.remove();
  const site = document.createElement('span');
  site.className = 'tk-rich__site';
  site.textContent = tkCleanSite(meta.ogSiteName || meta.applicationName, host);
  row.append(fav, site);
  if (when) {
    const time = document.createElement('span');
    time.className = 'tk-rich__time';
    time.textContent = when;
    row.appendChild(time);
  }
  if (fresh) {
    const badge = document.createElement('span');
    badge.className = 'tk-rich__new';
    badge.textContent = 'NEW';
    row.appendChild(badge);
  }
  const rv = document.createElement('span');
  rv.className = 'tk-rich__reader';
  rv.title = 'Opens in reader view';
  rv.innerHTML = '<i class="material-icons" aria-hidden="true">chrome_reader_mode</i>';
  row.appendChild(rv);

  // Headline: the full og:title when Google cut the title short
  const full = (meta.ogTitle || meta.twitterTitle || '').trim();
  const shown = titleA.textContent.trim();
  if (full && full.length >= shown.replace(/\s*(\.\.\.|…)$/, '').length && full.length < 220) {
    titleA.textContent = full;
  }

  // Summary: the page's own description, else Google's snippet minus the date
  if (snippet) {
    const desc = (meta.ogDescription || meta.twitterDescription || '').trim();
    if (desc.length > 40) snippet.textContent = desc;
    else if (m) snippet.textContent = plain.slice(m[0].length);
    snippet.classList.add('tk-rich__summary');
  }

  // Byline
  const author = (meta.author || '').trim();
  const norm = s => s.toLowerCase().replace(/[^a-z0-9\u0B80-\u0BFF]/g, '');
  const sameAsSite = norm(author) === norm(site.textContent) || norm(host).includes(norm(author));
  if (author && !sameAsSite && !/^https?:|^@/.test(author) && author.length < 60) {
    const by = document.createElement('div');
    by.className = 'tk-rich__by';
    by.textContent = 'By ' + author;
    (snippet ? snippet.parentNode : card).appendChild(by);
  }

  const inner = card.querySelector('.gs-webResult') || card;
  inner.insertBefore(row, inner.firstChild);
  card.classList.add('tk-rich-card');
}

/* ---------- Bottom dock: [share] [topic pills] [+] [live time] ---------- */
// Main page only (the one with the live clock). Gathers the share button,
// topic bar, its + button and the clock into one row above the tab bar.
// Runs after the topic-bar code above has created the + button.
document.addEventListener('DOMContentLoaded', () => {
  const clock = document.getElementById('clockDisplay');
  const bar = document.querySelector('nav.power');
  if (!clock || !bar || document.querySelector('.tk-dock')) return;
  const share = document.querySelector('.a2a_kit.a2a_floating_style');
  const toggle = document.querySelector('.tk-tags-toggle');

  const dock = document.createElement('div');
  dock.className = 'tk-dock';
  bar.before(dock);
  if (share) { share.removeAttribute('style'); dock.appendChild(share); }
  dock.appendChild(bar);                  // absolutely placed in the gap (see style.css)
  if (toggle) dock.appendChild(toggle);   // must stay right after the bar (CSS uses "+")
  dock.appendChild(clock);
  updateClock();
  window.dispatchEvent(new Event('resize'));   // re-measure whether the pills overflow
});

/* ---------- Source filter: [All results] [Choose source ▾] ---------- */
// Google renders one tab per source (Federal, Vikatan, ...). We keep the
// first ("All results") as a pill, hide the rest, and offer them in a small
// custom dropdown (button + popover list, with an initial badge per source).
// Picking one clicks Google's own (hidden) tab, so search behaviour is
// unchanged. Called on every results render; safe to repeat.
// Sources left out of the dropdown (case-insensitive). X.COM is not linked to
// any site in the Google search engine, so it shows the same results as All;
// YouTurn and Malaimurasu return no results.
const TK_SOURCE_HIDE = ['X.COM', 'YouTurn', 'Malaimurasu'];
// Under this many results from a chosen source, a hint suggests Tamil keywords
const TK_SOURCE_FEW = 5;
const TK_SOURCE_KEYWORDS = ['தமிழகம்', 'சென்னை', 'இன்று'];

const TK_SRC_TONES = ['#e53935', '#8e24aa', '#3949ab', '#039be5', '#00897b', '#7cb342', '#fb8c00', '#6d4c41', '#d81b60', '#5e35b1'];
function tkSourceTone(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return TK_SRC_TONES[h % TK_SRC_TONES.length];
}

function tkSyncSourcePicker() {
  const area = document.querySelector('.gsc-control-cse .gsc-refinementsArea');
  if (!area) return;
  const headers = Array.from(area.querySelectorAll('.gsc-refinementHeader'));
  if (headers.length < 3) return;                      // nothing worth a dropdown
  const all = headers[0];
  const sources = headers.slice(1);
  const label = h => h.textContent.trim();

  let wrap = area.querySelector('.tk-source');
  if (!wrap) {
    wrap = tkBuildSourcePicker(area, label);
    // Google swaps in fresh tabs and flips their classes when a source is
    // picked: re-sync (at most once per frame). The sync below only writes
    // when something differs, so its own changes don't re-trigger this.
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; try { tkSyncSourcePicker(); } catch (e) {} });
    }).observe(area, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }
  // keep the dropdown right after "All results", even if Google re-rendered
  if (all.nextElementSibling !== wrap) all.after(wrap);

  const list = wrap.querySelector('.tk-source__list');
  const hide = TK_SOURCE_HIDE.map(n => n.toLowerCase());
  const names = sources.map(label).filter(n => !hide.includes(n.toLowerCase()));
  if (list.dataset.names !== names.join('|')) {
    const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const item = (value, name, badge, tone) =>
      '<li role="option" tabindex="-1" class="tk-source__opt" data-value="' + esc(value) + '" aria-selected="false">' +
        '<span class="tk-source__badge" style="--tone:' + tone + '">' + badge + '</span>' +
        '<span class="tk-source__name">' + esc(name) + '</span>' +
        '<i class="material-icons tk-source__tick" aria-hidden="true">check</i>' +
      '</li>';
    list.innerHTML =
      item('', 'All sources', '<i class="material-icons" aria-hidden="true">apps</i>', 'var(--color-primary-d)') +
      names.map(n => item(n, n, esc(n.charAt(0).toUpperCase()), tkSourceTone(n))).join('');
    list.dataset.names = names.join('|');
  }
  sources.forEach(h => { if (!h.classList.contains('tk-src-hidden')) h.classList.add('tk-src-hidden'); });

  const active = area.querySelector('.gsc-refinementhActive');
  const chosen = active && active !== all ? label(active) : '';
  if (wrap.dataset.value !== chosen || !wrap.dataset.synced) {
    wrap.dataset.value = chosen;
    wrap.dataset.synced = '1';
    wrap.querySelector('.tk-source__label').textContent = chosen || 'Choose source';
    const badge = wrap.querySelector('.tk-source__btn .tk-source__badge');
    if (chosen) { badge.textContent = chosen.charAt(0).toUpperCase(); badge.style.setProperty('--tone', tkSourceTone(chosen)); badge.hidden = false; }
    else badge.hidden = true;
    wrap.classList.toggle('is-active', !!chosen);
  }
  list.querySelectorAll('.tk-source__opt').forEach(o => {
    const sel = String(o.dataset.value === chosen);
    if (o.getAttribute('aria-selected') !== sel) o.setAttribute('aria-selected', sel);
  });
  tkSyncSourceHint(area, chosen);
}

// A hint keyword was tapped: Google resets to All results for every new
// search, so once those results have rendered, pick the same source again
// (once, within a few seconds, with Google's tab looked up fresh).
function tkRepickSource() {
  const pending = window.tkPendingSource;
  if (!pending) return;
  if (Date.now() - pending.at > 10000) { window.tkPendingSource = null; return; }
  const area = document.querySelector('.gsc-control-cse .gsc-refinementsArea');
  const active = area && area.querySelector('.gsc-refinementhActive');
  const headers = area ? Array.from(area.querySelectorAll('.gsc-refinementHeader')) : [];
  if (!active || active !== headers[0]) return;     // not on All results (yet)
  window.tkPendingSource = null;
  setTimeout(() => {
    const fresh = Array.from(document.querySelectorAll('.gsc-control-cse .gsc-refinementHeader'))
      .find(h => h.textContent.trim() === pending.name);
    if (fresh) fresh.click();
  }, 150);
}

// "Only 3 results from Vikatan for “tamilnadu”" + [All sources] and one-tap
// keywords (the keyword keeps the source). Some sources are thin in Google's
// index, and Tamil sites rarely use English words. Shown once results are in.
function tkSyncSourceHint(area, chosen) {
  let hint = document.querySelector('.tk-src-hint');
  const box = document.querySelector('.gsc-control-cse .gsc-tabdActive');
  let count = -1;                                    // -1: still loading
  if (chosen && box) {
    const none = box.querySelector('.gs-no-results-result');
    const cards = box.querySelectorAll('.gsc-webResult.gsc-result').length;
    if (none) count = 0;
    else if (cards) count = cards;
  }
  const query = currentQuery();
  const show = chosen && count >= 0 && count < TK_SOURCE_FEW;
  const key = show ? chosen + '|' + count + '|' + query : '';
  if (!show) { if (hint) hint.remove(); return; }
  if (hint && hint.dataset.key === key && hint.previousElementSibling === area) return;

  if (!hint) { hint = document.createElement('div'); hint.className = 'tk-src-hint'; hint.setAttribute('role', 'status'); }
  hint.dataset.key = key;
  hint.textContent = '';
  const icon = document.createElement('i');
  icon.className = 'material-icons';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = 'lightbulb';
  const text = document.createElement('p');
  const b = document.createElement('b');
  b.textContent = chosen;
  text.append(count === 0 ? 'No results from ' : 'Only ' + count + (count === 1 ? ' result' : ' results') + ' from ', b,
    query ? ' for “' + query + '”. ' : '. ', 'Try all sources, or another word:');
  const chips = document.createElement('div');
  chips.className = 'tk-src-hint__chips';
  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.className = 'is-primary';
  allBtn.textContent = 'All sources';
  allBtn.addEventListener('click', () => {
    const first = area.querySelector('.gsc-refinementHeader');
    if (first) first.click();
  });
  chips.appendChild(allBtn);
  TK_SOURCE_KEYWORDS.filter(k => k !== query).forEach(k => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '#' + k;
    btn.addEventListener('click', () => {
      window.tkPendingSource = { name: chosen, at: Date.now() };
      // Same as typing the word in the search box; the hash route is the fallback
      let el = null;
      try { const all = google.search.cse.element.getAllElements(); el = all[Object.keys(all)[0]]; } catch (e) {}
      if (el && el.execute) el.execute(k);
      else location.hash = '#gsc.tab=0&gsc.q=' + encodeURIComponent(k + ' ') + '&gsc.sort=date';
    });
    chips.appendChild(btn);
  });
  const body = document.createElement('div');
  body.append(text, chips);
  hint.append(icon, body);
  if (hint.previousElementSibling !== area) area.after(hint);
}

function tkBuildSourcePicker(area, label) {
  const wrap = document.createElement('div');
  wrap.className = 'tk-source';
  wrap.innerHTML =
    '<button type="button" class="tk-source__btn" aria-haspopup="listbox" aria-expanded="false">' +
      '<span class="tk-source__badge" hidden></span>' +
      '<i class="material-icons tk-source__lead" aria-hidden="true">newspaper</i>' +
      '<span class="tk-source__label">Choose source</span>' +
      '<i class="material-icons tk-source__chev" aria-hidden="true">expand_more</i>' +
    '</button>' +
    '<div class="tk-source__pop" hidden>' +
      '<p class="tk-source__title">Filter by source</p>' +
      '<ul class="tk-source__list" role="listbox" aria-label="Filter by news source"></ul>' +
    '</div>';
  const btn = wrap.querySelector('.tk-source__btn');
  const pop = wrap.querySelector('.tk-source__pop');
  const list = wrap.querySelector('.tk-source__list');
  const opts = () => Array.from(list.querySelectorAll('.tk-source__opt'));

  function place() {
    const r = btn.getBoundingClientRect();
    const w = Math.min(260, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left, window.innerWidth - w - 12));
    pop.style.left = left + 'px';
    pop.style.width = w + 'px';
    const below = window.innerHeight - r.bottom - 16;
    const above = r.top - 16;
    if (below < 220 && above > below) {           // not enough room: open upwards
      pop.style.top = 'auto';
      pop.style.bottom = (window.innerHeight - r.top + 6) + 'px';
      pop.style.maxHeight = Math.min(360, above) + 'px';
    } else {
      pop.style.bottom = 'auto';
      pop.style.top = (r.bottom + 6) + 'px';
      pop.style.maxHeight = Math.min(360, below) + 'px';
    }
  }
  function open() {
    if (!pop.hidden) return;
    pop.hidden = false;
    place();
    void pop.offsetWidth;
    wrap.classList.add('is-open');
    btn.setAttribute('aria-expanded', 'true');
    const cur = opts().find(o => o.getAttribute('aria-selected') === 'true') || opts()[0];
    if (cur) {
      cur.focus({ preventScroll: true });
      list.scrollTop = Math.max(0, cur.offsetTop - list.clientHeight / 2);
    }
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
  }
  function close(focusBtn) {
    if (pop.hidden) return;
    wrap.classList.remove('is-open');
    btn.setAttribute('aria-expanded', 'false');
    pop.hidden = true;
    document.removeEventListener('pointerdown', outside, true);
    window.removeEventListener('resize', onMove);
    window.removeEventListener('scroll', onMove, true);
    if (focusBtn === true) btn.focus();
  }
  function outside(e) { if (!wrap.contains(e.target)) close(); }
  // Page scrolls or resizes: keep the list under the button; close it once the button is off screen
  function onMove(e) {
    if (e && e.target && e.target.nodeType === 1 && pop.contains(e.target)) return;
    const r = btn.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) close();
    else place();
  }
  function pick(o) {
    close(true);
    const v = o.dataset.value;
    const current = Array.from(area.querySelectorAll('.gsc-refinementHeader'));
    const target = v ? current.find(h => label(h) === v) : current[0];
    if (target) target.click();
  }

  btn.addEventListener('click', () => (pop.hidden ? open() : close(true)));
  btn.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); }
  });
  list.addEventListener('click', e => { const o = e.target.closest('.tk-source__opt'); if (o) pick(o); });
  list.addEventListener('keydown', e => {
    const all = opts();
    const i = all.indexOf(document.activeElement);
    let next = null;
    if (e.key === 'ArrowDown') next = all[Math.min(all.length - 1, i + 1)];
    else if (e.key === 'ArrowUp') next = all[Math.max(0, i - 1)];
    else if (e.key === 'Home') next = all[0];
    else if (e.key === 'End') next = all[all.length - 1];
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (all[i]) pick(all[i]); return; }
    else if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') e.preventDefault(); close(e.key === 'Escape'); return; }
    if (next) { e.preventDefault(); next.focus({ preventScroll: false }); }
  });
  return wrap;
}

/* ---------- Load more: one button in place of Google's 1 2 3… page numbers ---------- */
// Off switch: false brings Google's page numbers back.
const TK_LOAD_MORE = true;
// Earlier pages' cards stay on screen in a holder (.tk-more-prev) that is put
// back at the top of the results each time Google renders the next page.
const tkMore = { key: '', held: null, busy: false, timer: 0, y: 0 };

function tkMoreKey() {
  const active = document.querySelector('.gsc-control-cse .gsc-refinementhActive');
  return currentQuery() + '|' + (active ? active.textContent.trim() : '');
}

// Active results box, its card area, the page number (null: unknown) and
// Google's next-page link: numbered pages on desktop, a "Next" link on phones
function tkMoreState() {
  const box = document.querySelector('.gsc-control-cse .gsc-tabdActive');
  const area = box && (box.querySelector('.gsc-expansionArea') || box);
  const cur = box && box.querySelector('.gsc-cursor-current-page');
  let next = cur && cur.nextElementSibling;
  while (next && !next.classList.contains('gsc-cursor-page')) next = next.nextElementSibling;
  if (!next && box) next = box.querySelector('.gsc-cursor-box .gsc-cursor-next-page');
  if (!next && box) {                              // later pages: only the arrow is left
    const arrow = box.querySelector('.gsc-cursor-box .gsc-cursor-container-next');
    if (arrow && arrow.firstElementChild) next = arrow;
  }
  const m = /[#&]gsc\.page=(\d+)/.exec(location.hash);
  const page = m ? parseInt(m[1], 10) : cur ? parseInt(cur.textContent, 10) || 1 : null;
  return { box, area, page, next };
}

function tkMoreButton() {
  let wrap = document.querySelector('.tk-more');
  if (wrap) return wrap;
  const cse = document.querySelector('.gsc-control-cse');
  if (!cse) return null;
  wrap = document.createElement('div');
  wrap.className = 'tk-more';
  wrap.hidden = true;
  wrap.innerHTML =
    '<button type="button" class="tk-more__btn">' +
      '<i class="material-icons" aria-hidden="true">expand_more</i><span>Load more news</span>' +
    '</button>';
  wrap.querySelector('button').addEventListener('click', tkLoadMore);
  cse.after(wrap);
  return wrap;
}

function tkSetMoreButton(wrap, mode) {
  const btn = wrap.querySelector('button');
  const icon = btn.querySelector('.material-icons');
  const label = btn.querySelector('span');
  btn.classList.toggle('is-busy', mode === 'busy');
  btn.classList.toggle('is-done', mode === 'done');
  btn.disabled = mode !== 'more';
  btn.setAttribute('aria-busy', mode === 'busy' ? 'true' : 'false');
  icon.textContent = mode === 'busy' ? 'autorenew' : mode === 'done' ? 'done_all' : 'expand_more';
  label.textContent = mode === 'busy' ? 'Loading…' : mode === 'done' ? 'You’re all caught up' : 'Load more news';
}

// Runs after every render (see tkEnrichResults)
function tkSyncLoadMore() {
  if (!TK_LOAD_MORE) return;
  const wrap = tkMoreButton();
  if (!wrap) return;
  document.documentElement.classList.add('tk-has-loadmore');
  const { box, area, page, next } = tkMoreState();
  const key = tkMoreKey();
  const wasBusy = tkMore.busy;
  // A new search, source or refresh starts again at page 1
  if (key !== tkMore.key || (page !== null ? page <= 1 : !wasBusy)) tkMore.held = null;
  tkMore.key = key;
  tkMore.busy = false;
  clearTimeout(tkMore.timer);

  if (tkMore.held && area && area.firstChild !== tkMore.held) area.insertBefore(tkMore.held, area.firstChild);

  const hasCards = !!(box && box.querySelector('.gsc-webResult.gsc-result') && !box.querySelector('.gs-no-results-result'));
  wrap.hidden = !hasCards || (!next && !tkMore.held);
  tkSetMoreButton(wrap, next ? 'more' : 'done');

  // Bring the first new card into view (Google jumps to the top when it pages)
  if (wasBusy && tkMore.held && area) {
    const first = Array.from(area.querySelectorAll('.gsc-webResult.gsc-result')).find(c => !tkMore.held.contains(c));
    window.scrollTo(0, tkMore.y);
    if (first) {
      requestAnimationFrame(() => {
        const top = first.getBoundingClientRect().top + window.scrollY - 90;
        window.scrollTo({ top, behavior: 'smooth' });
      });
    }
  }
}

function tkLoadMore() {
  const { area, next } = tkMoreState();
  const wrap = document.querySelector('.tk-more');
  if (!next || !area || tkMore.busy) return;
  let held = tkMore.held;
  if (!held) { held = document.createElement('div'); held.className = 'tk-more-prev'; }
  if (area.firstChild !== held) area.insertBefore(held, area.firstChild);
  // Move this page's cards into the holder: they stay where they are on screen
  Array.from(area.querySelectorAll('.gsc-webResult.gsc-result'))
    .filter(c => !held.contains(c))
    .forEach(c => held.appendChild(c));
  tkMore.held = held;
  tkMore.key = tkMoreKey();
  tkMore.busy = true;
  tkMore.y = window.scrollY;
  if (wrap) tkSetMoreButton(wrap, 'busy');
  // If Google never answers, let the user try again
  tkMore.timer = setTimeout(() => {
    tkMore.busy = false;
    if (wrap) tkSetMoreButton(wrap, tkMoreState().next ? 'more' : 'done');
  }, 10000);
  next.click();
}

/* ---------- Bottom tabs: tap the open tab again to go up, then to refresh ---------- */
// Off switch: false makes the open tab do what it did before (scroll up only).
const TK_TAB_REFRESH = true;

document.addEventListener('click', e => {
  if (!TK_TAB_REFRESH) return;
  const tab = e.target.closest && e.target.closest('.header .tablink[data-q]');
  if (!tab || !tab.classList.contains('active')) return;
  if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;   // new tab/window
  e.preventDefault();
  // Scrolled down: the tab's own topFunction() takes the page back up
  if ((window.scrollY || document.documentElement.scrollTop) > 200) return;
  tkRefreshTab(tab);
});

function tkRefreshTab(tab) {
  let el = null;
  try { const all = google.search.cse.element.getAllElements(); el = all[Object.keys(all)[0]]; } catch (e) {}
  if (!el || !el.execute || tab.classList.contains('is-refreshing')) return;
  tkMore.held = null;
  const icon = tab.querySelector('.material-icons');
  if (icon) { tab.dataset.icon = icon.textContent; icon.textContent = 'refresh'; }
  tab.classList.add('is-refreshing');
  tab.setAttribute('aria-busy', 'true');
  tkMore.refreshTimer = setTimeout(tkTabRefreshed, 10000);
  el.execute(tab.dataset.q + ' ');
}

function tkTabRefreshed() {
  clearTimeout(tkMore.refreshTimer);
  document.querySelectorAll('.tablink.is-refreshing').forEach(tab => {
    tab.classList.remove('is-refreshing');
    tab.removeAttribute('aria-busy');
    const icon = tab.querySelector('.material-icons');
    if (icon && tab.dataset.icon) icon.textContent = tab.dataset.icon;
  });
}
