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
  // Browser / status-bar colour follows the header
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta && document.head) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  if (meta) meta.setAttribute('content', dark ? '#5c0f12' : '#d32f2f');
}

function toggleDarkMode(e) {
  const next = document.documentElement.getAttribute('data-theme') !== 'dark';
  try { localStorage.setItem(DARK_KEY, next ? 'dark' : 'light'); } catch (_) {}

  const icon = document.getElementById('darkModeIcon');
  const btn  = icon && icon.closest('button');
  if (btn) { btn.classList.remove('tk-spin'); void btn.offsetWidth; btn.classList.add('tk-spin'); }

  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { applyTheme(next); return; }

  // Circular reveal from the toggle where View Transitions exist
  if (document.startViewTransition) {
    const r = btn ? btn.getBoundingClientRect() : { left: innerWidth, top: 0, width: 0, height: 0 };
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const vt = document.startViewTransition(() => applyTheme(next));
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
    btn.innerHTML = '<i class="material-icons" aria-hidden="true">expand_less</i>';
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
  const nav = document.getElementById('mySidenav');
  if (!nav) return;
  nav.style.width = '355px';
  document.body.classList.add('nav-open');
}
function closeNav() {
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
    if (el) el.textContent = text;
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
const TK_READER_ENDPOINT = '';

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
